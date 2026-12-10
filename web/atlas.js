import {filterEvents, parseRequest, validEvents} from './scout.js';

const el = id => document.getElementById(id);
function make(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
const dateFormat = new Intl.DateTimeFormat('en-IN', {day:'numeric', month:'short', timeZone:'Asia/Kolkata'});
const timeFormat = new Intl.DateTimeFormat('en-IN', {day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kolkata'});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const viewOptions = () => ({animate:!reduced.matches});
const indiaBounds = [[6.5,67],[36.8,98]];
const apBounds = [[12.4,76.7],[19.7,85]];
const modeName = {online:'Online', offline:'In person', hybrid:'Hybrid', unspecified:'Mode unlisted'};
const cityKey = event => event.point?.join(',') || '';
const listingCount = n => n + (n === 1 ? ' listing' : ' listings');
let snapshot, failedRefresh = false, busy = false, lastSignature = '', selected = '', map, markers;
let groups = new Map(), pins = new Map(), shown = [], baseError = '', pendingRequest = false;
let initialFit = true;
let area, places = [], placeLayer;
function mapStatus(message) {
  el('mapStatus').textContent = [baseError,message].filter(Boolean).join(' ');
}
function fitIndia() {
  initialFit = true;
  map?.fitBounds(indiaBounds, {padding:[12,12], animate:false});
}
function setupMap() {
  if (!window.L || !L.markerClusterGroup) {
    baseError = 'Map unavailable. All listings are available in the directory.';
    mapStatus('');
    el('resetMap').hidden = true;
    return;
  }
  map = L.map('eventMap', {scrollWheelZoom:false, minZoom:3, maxZoom:9, zoomSnap:0.25,
    maxBounds:[[-8,46],[48,114]], maxBoundsViscosity:1});
  map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a> · Leaflet');
  map.createPane('rivers').style.zIndex = 403;
  map.getPane('rivers').style.pointerEvents = 'none';
  fetch('map-rivers.json').then(response => {
    if (!response.ok) throw Error('River data unavailable');
    return response.json();
  }).then(data => {
    const rivers = L.geoJSON(data, {
      pane: 'rivers', interactive: false,
      style: {color:'#4286ad', weight:1.15, opacity:.6}
    });
    function updateRivers() {
      if (map.getZoom() >= 5) rivers.addTo(map);
      else rivers.remove();
    }
    map.on('zoomend', updateRivers);
    updateRivers();
  }).catch(() => {});
  placeLayer = L.layerGroup().addTo(map);
  map.on('moveend', drawPlaces);
  fetch('map-places.json').then(response => {
    if (!response.ok) throw Error('Place labels unavailable');
    return response.json();
  }).then(data => {places = data.cities; drawPlaces();}).catch(() => {});
  fitIndia();
  map.on('zoomstart movestart', () => {initialFit = false;});
  map.on('resize', () => {if (initialFit) fitIndia();});
  // Leaflet emits synchronous move events for a non-animated fit.
  el('resetMap').onclick = () => {selectCity(''); fitIndia(); initialFit = true;};
  L.control.scale({position:'bottomright', imperial:false, maxWidth:70}).addTo(map);
  fetch('regional-map.json').then(r => {
    if (!r.ok) throw Error();
    return r.json();
  }).then(data => {
    L.geoJSON(data, {interactive:false, style:({properties:p}) => p.boundary
      ? {color:'#81988d',weight:0.75,opacity:.87}
      : {color:p.india ? '#446c66' : '#a9b8b1', weight:p.india ? 1.55 : .7,
         fillColor:p.india ? '#fff5db' : '#e8ece3', fillOpacity:1}
    }).addTo(map);
  }).catch(() => {
    baseError = 'Geography unavailable. Use the directory for event locations.';
    mapStatus('');
  });
  // Graticules follow the projection and keep their positions when the map moves.
  const grid = {color:'#5f8095', weight:.65, opacity:.17, dashArray:'2 5', interactive:false};
  map.createPane('graticule').style.zIndex = 405;
  for (let lat = -15; lat <= 55; lat += 5) L.polyline([[lat,33],[lat,125]], {...grid, pane:'graticule'}).addTo(map);
  for (let lon = 35; lon <= 125; lon += 5) L.polyline([[-17,lon],[58,lon]], {...grid, pane:'graticule'}).addTo(map);
  for (const [lat,lon,label,kind] of [[23.8,80.8,'I N D I A','nation'],[29,68.7,'PAKISTAN',''],[31.6,88.8,'CHINA',''],
    [28.3,84,'NEPAL',''],[27.5,90.4,'BHUTAN',''],[21,94.2,'MYANMAR',''],
    [7.6,81.1,'SRI LANKA',''],[14.8,68.2,'Arabian Sea','water'],[14.9,89.6,'Bay of Bengal','water'],[3.1,79,'Indian Ocean','water']]) {
    L.marker([lat,lon], {interactive:false,keyboard:false, icon:L.divIcon({className:'geo-label '+kind,
      html:label,iconSize:[112,20],iconAnchor:[56,10]})}).addTo(map);
  }
  markers = L.markerClusterGroup({maxClusterRadius:30,showCoverageOnHover:false,animate:false,zoomToBoundsOnClick:true,
    iconCreateFunction(cluster) {
      const cities = cluster.getAllChildMarkers();
      const n = cities.reduce((sum,p) => sum + p.options.eventCount, 0);
      cluster.options.title = listingCount(n)+' in '+cities.map(p=>p.options.city).join(', ')+'. Zoom in.';
      return L.divIcon({className:'city-marker metro-cluster', html:String(n), iconSize:[32,32]});
    }}).addTo(map);
  map.on('moveend zoomend resize', scheduleLabels);
  markers.on('spiderfied unspiderfied animationend', scheduleLabels);
}
let labelFrame = 0;
setupMap();

function drawPlaces() {
  if (!placeLayer) return;
  placeLayer.clearLayers();
  const zoom = map.getZoom();
  if (zoom < 5.5 || el('live-map').classList.contains('list-only')) return;
  const occupied = [];
  for (const [lat, lon, name, rank] of places) {
    if ((zoom < 6.5 && rank > 5) || !map.getBounds().contains([lat, lon])) continue;
    const {x, y} = map.latLngToContainerPoint([lat, lon]);
    if (occupied.some(([left, top]) => Math.abs(x - left) < 84 && Math.abs(y - top) < 22)) continue;
    occupied.push([x, y]);
    const label = make('span', name);
    label.setAttribute('aria-hidden', 'true');
    L.marker([lat, lon], {
      interactive: false, keyboard: false, zIndexOffset: -1000,
      icon: L.divIcon({className:'geo-label context-place', html:label, iconSize:[100,18], iconAnchor:[50,9]})
    }).addTo(placeLayer);
    if (occupied.length === 34) break;
  }
  scheduleLabels();
}

function setListView(listOnly) {
  el('live-map').classList.toggle('list-only', listOnly);
  el('atlasMapView').setAttribute('aria-pressed', String(!listOnly));
  el('atlasListView').setAttribute('aria-pressed', String(listOnly));
  if (!listOnly) {map.invalidateSize({pan:false}); drawPlaces();}
}
if (map) {
  el('atlasViewbar').hidden = false;
  el('searchMapArea').hidden = false;
  el('atlasMapView').onclick = () => setListView(false);
  el('atlasListView').onclick = () => setListView(true);
  el('searchMapArea').onclick = () => {
    area = map.getBounds();
    updateFilters();
  };
  el('clearMapArea').onclick = () => {
    area = null;
    updateFilters();
    (el('live-map').classList.contains('list-only') ? el('atlasListView') : el('searchMapArea')).focus();
  };
}

function scheduleLabels() {
  cancelAnimationFrame(labelFrame);
  labelFrame = requestAnimationFrame(labelCities);
}
function labelCities() {
  const canvas = el('eventMap'), bounds = canvas.getBoundingClientRect(), used = [];
  canvas.querySelectorAll('.city-caption').forEach(label => label.remove());
  for (const blocker of canvas.querySelectorAll('.city-marker,.leaflet-control,.geo-label')) {
    if (blocker.matches('.city-marker') && blocker.title) blocker.setAttribute('aria-label',blocker.title);
    if (blocker.matches('.geo-label')) {
      const range = document.createRange(); range.selectNodeContents(blocker);
      used.push(range.getBoundingClientRect());
    } else used.push(blocker.getBoundingClientRect());
  }
  const parents = new Set([...pins.values()].map(pin => markers.getVisibleParent(pin)).filter(Boolean));
  const ordered = [...parents].map(parent => {
    const children = parent.getAllChildMarkers?.() || [parent];
    children.sort((a,b) => b.options.eventCount-a.options.eventCount);
    const first = children[0];
    return {icon:parent.getElement(),name:first.options.city+(children.length>1?' +'+(children.length-1):''),
      weight:children.reduce((n,pin)=>n+pin.options.eventCount,0)};
  }).sort((a,b)=>b.weight-a.weight);
  let count=0;
  for (const {icon,name} of ordered) {
    if (!icon || !name) continue;
    const label = make('span',name,'city-caption'); label.setAttribute('aria-hidden','true');
    icon.append(label);
    let fitted = false;
    for (const side of ['right','left']) {
      label.dataset.side=side;
      const box = label.getBoundingClientRect();
      if (box.left < bounds.left+6 || box.right > bounds.right-6 || box.bottom > bounds.bottom-12 || box.top < bounds.top+8) continue;
      if (used.some(r=>box.left < r.right+1 && box.right > r.left-1 && box.top < r.bottom+2 && box.bottom > r.top-2)) continue;
      used.push(box); fitted = true; break;
    }
    if (!fitted) label.remove();
    else if (++count >= (map.getZoom() < 5 ? 6 : 15)) break;
  }
}

function selectCity(key) {
  selected = groups.has(key) ? key : '';
  el('citySheet').hidden = !selected;
  for (const card of el('eventList').querySelectorAll('.event-card'))
    card.classList.toggle('active', Boolean(selected) && card.dataset.city === selected);
  for (const [city,pin] of pins)
    pin.getElement()?.classList.toggle('selected', city === selected);
  if (!selected) return;
  const events = groups.get(selected);
  el('cityName').textContent = events[0].city || events[0].state || 'Mapped city';
  el('citySummary').textContent = listingCount(events.length)+' · First event ends '+dateFormat.format(new Date(events[0].end));
}
el('cityListings').onclick = () => {
  const link = el('eventList').querySelector('.event-card.active a');
  if (link) {link.focus({preventScroll:true}); link.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});}
};
el('dismissCity').onclick = () => {
  const destination = pins.get(selected)?.getElement() || el('resetMap');
  selectCity('');
  destination.focus({preventScroll:true});
};
function showOnMap(event) {
  setListView(false);
  map.setView(event.point,7,viewOptions());
  selectCity(cityKey(event));
  el('cityListings').focus({preventScroll:true});
  el('citySheet').scrollIntoView({block:'nearest',behavior:reduced.matches?'instant':'smooth'});
}

function cardFor(event) {
  const key = cityKey(event);
  const card = make('article', '', 'event-card');
  card.dataset.url = event.url; card.dataset.city = key;
  const meta = make('div', '', 'event-meta');
  meta.append(make('em',modeName[event.mode],'event-mode '+event.mode));
  const place = event.city || event.state;
  if (place || event.mode !== 'online') meta.append(make('span',place || 'Location unlisted','event-place'));
  card.append(meta,make('h3',event.title),make('p',event.host || 'Organizer unlisted','event-host'));
  const foot = make('div','','event-footer');
  const time = make('time','Ends '+dateFormat.format(new Date(event.end)),'event-end');
  time.dateTime = event.end; time.title = timeFormat.format(new Date(event.end))+' IST';
  const actions = make('div','','event-actions');
  if (map && key) {
    const locate = make('button','Locate');
    locate.setAttribute('aria-label','Locate '+event.title+' on the map');
    locate.onclick = () => showOnMap(event);
    actions.append(locate);
  }
  const link = make('a','Listing ↗'); link.href = event.url;
  link.setAttribute('aria-label','View '+event.title+' on Unstop');
  actions.append(link); foot.append(time,actions); card.append(foot);
  return card;
}
function drawPins(items) {
  markers?.clearLayers(); groups = new Map(); pins = new Map();
  for (const e of items) {
    const key = cityKey(e);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(e);
  }
  if (!markers) return;
  for (const [key,events] of groups) {
    const first = events[0], city = first.city || first.state || 'Mapped city';
    const name = city+' · '+listingCount(events.length);
    const pin = L.marker(first.point,{title:name,alt:name,city,eventCount:events.length,
      icon:L.divIcon({className:'city-marker',html:String(events.length),iconSize:[26,26]})});
    pin.bindTooltip(make('span',name),{direction:'top',offset:[0,-12]});
    pin.on('click',() => {selectCity(key); el('cityListings').focus({preventScroll:true});});
    pins.set(key,pin);
  }
  markers.addLayers([...pins.values()]);
  scheduleLabels();
}

const mission = el('mission'), search = el('atlasSearch'), deadline = el('deadlineFilter');
let place = '';
function state() {return {mission:mission.value,query:search.value.trim(),days:Number(deadline?.value || 0),place};}
function choose(select, value) {
  if (select && [...select.options].some(option => option.value === String(value))) select.value = String(value);
}
const params = new URLSearchParams(location.search);
choose(mission, params.get('view')); choose(deadline,params.get('days'));
search.value = (params.get('q') || '').slice(0,180);
place = (params.get('place') || '').slice(0,180);
const sharedArea = params.get('area')?.split(',').map(Number);
if (map && sharedArea?.length === 4 && sharedArea.every(Number.isFinite)) {
  const [south, west, north, east] = sharedArea;
  if (south >= -8 && west >= 25 && north <= 55 && east <= 135 && south < north && west < east) {
    area = L.latLngBounds([south, west], [north, east]);
    map.fitBounds(area, {animate:false});
  }
}
function saveView() {
  const url = new URL(location.href), s = state();
  for (const [k,v] of [['view',s.mission === 'all' ? '' : s.mission], ['q',s.query], ['days',s.days], ['place',s.place]])
    if (v) url.searchParams.set(k,v); else url.searchParams.delete(k);
  if (area) {
    url.searchParams.set('area', [area.getSouth(),area.getWest(),area.getNorth(),area.getEast()].map(n => n.toFixed(5)).join(','));
  } else url.searchParams.delete('area');
  history.replaceState(null,'',url);
}
function isFiltered() {const s=state(); return Boolean(s.mission !== 'all' || s.days || s.query || s.place || area);}
function reset() {
  area = null;
  choose(mission,'all'); choose(deadline,0); search.value=''; place=''; el('scoutPrompt').value='';
  updateFilters(true); el('scoutReply').textContent='Filters cleared. Showing the national atlas.';
}
el('clearAtlas')?.addEventListener('click',reset);
function render() {
  if (!snapshot) return;
  const s = state(), {open,items:matches,fallback} = filterEvents(snapshot.events,s);
  const items = area ? matches.filter(event => event.point && area.contains(event.point)) : matches;
  shown = items;
  el('totalOpen').textContent = open.length;
  el('totalCities').textContent = new Set(open.map(cityKey).filter(Boolean)).size;
  el('totalOnline').textContent = open.filter(e => e.mode === 'online').length;
  const stale = failedRefresh || Date.now()-Date.parse(snapshot.checked) > 3600000;
  el('atlasTime').dataset.state = stale ? 'stale' : 'fresh';
  el('atlasTime').textContent = (stale?'Last available check':'Source checked')+' · '+timeFormat.format(new Date(snapshot.checked))+' IST · Unstop';
  const mapped = items.filter(e => e.point).length;
  el('scoutReport').textContent = (fallback ? (items.length ? 'No local AP matches. Showing online alternatives. ' : 'No local AP or online matches. ') : '')+
    listingCount(items.length)+(area ? ' in the selected map area' : s.place ? ' in '+s.place : '')+' · '+mapped+' mapped'+(s.days ? ' · ending in '+(s.days === 1 ? '24 hours' : s.days+' days') : '')+' · earliest end first';
  el('clearMapArea').hidden = !area;
  mapStatus(items.length && !mapped ? (items.every(e => e.mode === 'online') ? 'Online events have no map pins.' : 'These locations have no verified city coordinates.') : '');
  const list = el('eventList');
  const signature = JSON.stringify([items,isFiltered()]);
  if (signature === lastSignature) return;
  lastSignature = signature;
  const focused = document.activeElement;
  const wasInList = list.contains(focused);
  const focusedUrl = focused?.closest('.event-card')?.dataset.url;
  const scroll = list.scrollTop;
  drawPins(items);
  list.replaceChildren(...items.map(cardFor));
  if (!items.length) {
    const empty = make('div','','atlas-empty');
    empty.append(make('strong',isFiltered()?'No matching events':'No open events in this snapshot'),
      make('p',isFiltered()?'Try another place or widen the time window.':'The next source check may include more listings.'));
    if (isFiltered()) {
      const clear = make('button','Clear filters');
      clear.onclick = () => {reset(); search.focus();}; empty.append(clear);
    }
    list.append(empty);
  }
  selectCity(selected); list.scrollTop = scroll;
  if (wasInList && !focused.isConnected) {
    const card = [...list.children].find(c => c.dataset.url === focusedUrl);
    (card?.querySelector(focused.tagName) || list).focus({preventScroll:true});
  }
}
function fitResults() {
  if (!map || area || el('live-map').classList.contains('list-only')) return;
  if (state().query && shown.some(e => e.point)) {
    map.fitBounds(L.latLngBounds(shown.filter(e=>e.point).map(e=>e.point)),{padding:[48,48],maxZoom:6,...viewOptions()});
    if (groups.size === 1) selectCity(groups.keys().next().value);
  } else if (mission.value === 'ap' && shown.some(e => e.mode !== 'online')) map.fitBounds(apBounds,viewOptions());
  else {fitIndia(); initialFit = true;}
}
function updateFilters(fit=false) {
  pendingRequest = false;
  saveView(); selectCity(''); el('eventList').scrollTop=0; render();
  if (fit) fitResults();
  el('scoutReply').textContent='';
}
mission.onchange=() => updateFilters(true);
deadline?.addEventListener('change',() => updateFilters(true));
search.oninput=() => {place=''; updateFilters(false);};
function reply() {
  const s=state();
  const descriptor = [mission.selectedOptions[0]?.textContent, s.query ? '“'+s.query+'”' : '', s.days ? 'next '+(s.days === 1 ? '24 hours' : s.days+' days') : ''].filter(Boolean);
  el('scoutReply').textContent = listingCount(shown.length)+' · '+descriptor.join(' · ')+'.';
}
el('scoutForm').addEventListener('submit',ev => {
  if (ev.defaultPrevented) return;
  ev.preventDefault();
  const prompt = el('scoutPrompt').value.trim();
  const comparison = /^compare\s+(.+?)\s+(?:and|vs\.?)\s+(.+?)\s*[?!.]?$/i.exec(prompt);
  if (comparison) {
    const output = el('scoutReply');
    if (!snapshot) {
      output.textContent = 'Wait for listings to load, then try again.';
      return;
    }
    output.replaceChildren('Open listings by organizer-reported location. ');
    for (const city of comparison.slice(1)) {
      const place = city.trim();
      const {items} = filterEvents(snapshot.events, {place});
      const link = make('a', place + ' · ' + listingCount(items.length));
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set('place', place);
      url.hash = 'live-map';
      link.href = url.href;
      output.append(link, ' ');
    }
    if (el('atlasTime').dataset.state === 'stale') output.append('Using the last available snapshot.');
    return;
  }
  const result = parseRequest(prompt);
  if (result.hint) {el('scoutReply').textContent=result.hint; return;}
  if (result.reset) {reset(); return;}
  area = null;
  if (map && result.place) setListView(false);
  choose(mission,result.mission); choose(deadline,result.days); search.value=result.query; place=result.place || '';
  updateFilters(true);
  if (snapshot) reply();
  else {pendingRequest=true; el('scoutReply').textContent='Filters applied. Waiting for listing data.';}
});
for (const button of document.querySelectorAll('[data-scout]')) button.addEventListener('click',() => {
  el('scoutPrompt').value=button.dataset.scout;
  el('scoutForm').requestSubmit();
});

const remote='https://raw.githubusercontent.com/Dineshjnld/India/main/web/hackathon-map.json';
async function load(url) {
  const r = await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(9000)});
  if (!r.ok) throw Error();
  const data = await r.json();
  return {checked:data.checked,events:validEvents(data)};
}
function accept(data) {
  const first = !snapshot;
  if (first || Date.parse(data.checked) >= Date.parse(snapshot.checked)) snapshot = data;
  render();
  if (first && (isFiltered() || pendingRequest)) fitResults();
  if (pendingRequest) {reply(); pendingRequest=false;}
}
async function refresh() {
  if (busy) return;
  busy=true;
  render();
  const isPublic=document.documentElement.hasAttribute('data-public');
  try {
    // Paint the bundled edition immediately while also checking the publisher.
    const tasks = [load('hackathon-map.json').then(accept)];
    if (isPublic) tasks.push(load(remote).then(accept));
    const results = await Promise.allSettled(tasks);
    failedRefresh = results[results.length-1].status === 'rejected';
    if (snapshot) {render(); return;}
    el('atlasTime').dataset.state='error';
    el('atlasTime').textContent='Listing source unavailable.';
    el('scoutReport').textContent='No snapshot could be loaded.';
    if (pendingRequest) el('scoutReply').textContent='Filters saved. No listing data is available yet.';
    const retry=make('button','Retry loading'); retry.onclick=refresh;
    el('eventList').replaceChildren(make('p','Check your connection or try again.'),retry);
  } finally {busy=false;}
}
refresh();
setInterval(() => {if (!document.hidden) refresh();},60000);
document.addEventListener('visibilitychange',() => {if (!document.hidden) refresh();});
