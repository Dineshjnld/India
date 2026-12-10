const element = id => document.getElementById(id);
const node = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
const map = L.map('eventMap',{scrollWheelZoom:false,minZoom:3,maxZoom:12});
const countryBounds = [[6,66],[36,99]];
map.fitBounds(countryBounds);
map.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');
fetch('regional-map.json').then(r=>r.json()).then(region=>{
  L.geoJSON(region,{interactive:false,style:({properties:p})=>p.boundary
    ? {color:'#7ca2a9',weight:.85,opacity:.7}
    : {color:p.india?'#b4d9d7':'#52747e',weight:p.india?1.6:.8,fillColor:p.india?'#375e65':'#223f4c',fillOpacity:1}
  }).addTo(map);
}).catch(()=>{element('mapStatus').textContent='Basemap unavailable · use the event list';});
for(const [lat,lon,title] of [[24,78,'INDIA'],[30,69,'PAKISTAN'],[32,90,'CHINA'],[7,68,'ARABIAN SEA'],[13,90,'BAY OF BENGAL'],[7,81,'SRI LANKA']]){
  L.marker([lat,lon],{interactive:false,keyboard:false,icon:L.divIcon({
    className:'geo-label',html:title,iconSize:[112,18],iconAnchor:[56,9]})
  }).addTo(map);
}
element('resetMap').onclick=()=>{
  selectCity('');
  map.fitBounds(countryBounds);
};
const markers=L.markerClusterGroup({
  maxClusterRadius:32,showCoverageOnHover:false,animate:false,
  iconCreateFunction(cluster){
    const count=cluster.getAllChildMarkers().reduce((n,m)=>n+m.options.eventCount,0);
    return L.divIcon({className:'city-marker metro-cluster',html:String(count),iconSize:[32,32]});
  }
}).addTo(map);
let snapshot;
let selectedCity='';
let refreshFailed=false;
const cityKey=e=>e.point?.join(',');
const date=value=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
let groups=new Map();
let previousResults='';
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen=matchMedia('(max-width:760px)');
function selectCity(key) {
  const events=groups.get(key);
  selectedCity=events ? key : '';
  element('citySheet').hidden=!events;
  for(const card of element('eventList').children){
    card.classList.toggle('active',Boolean(events) && card.dataset.city===key);
  }
  if(!events)return;
  element('cityName').textContent=events[0].city;
  element('citySummary').textContent=events.length+' open '+(events.length===1?'listing':'listings')+
    ' · Next closing '+date(events[0].end);
  const first=document.querySelector('.event-card.active');
  if(first)element('eventList').scrollTop=first.offsetTop;
}
element('cityListings').onclick=()=>{
  const first=document.querySelector('.event-card.active a');
  if(first){
    first.focus({preventScroll:true});
    first.scrollIntoView({block:'nearest',behavior:reducedMotion.matches?'instant':'smooth'});
  }
};
element('dismissCity').onclick=()=>{
  selectCity('');
  element('resetMap').focus({preventScroll:true});
};
const params=new URLSearchParams(location.search);
if([...element('mission').options].some(o=>o.value===params.get('view')))element('mission').value=params.get('view');
element('atlasSearch').value=params.get('q') || '';
function saveView(){
  const url=new URL(location.href);
  for(const [key,value] of [['view',element('mission').value==='all'?'':element('mission').value],['q',element('atlasSearch').value.trim()]]){
    if(value)url.searchParams.set(key,value);
    else url.searchParams.delete(key);
  }
  history.replaceState(null,'',url);
}
function render() {
  if(!snapshot)return;
  const mission=element('mission').value;
  const query=element('atlasSearch').value.trim().toLowerCase();
  const open=snapshot.events.filter(e=>Date.parse(e.end)>Date.now());
  element('totalOpen').textContent=open.length;
  element('totalCities').textContent=new Set(open.filter(e=>e.point).map(cityKey)).size;
  element('totalOnline').textContent=open.filter(e=>e.mode==='online').length;
  let candidates=open.filter(e=>[e.title,e.host,e.city,e.state].join(' ').toLowerCase().includes(query));
  let fallback=false;
  if(mission==='ap'){
    const local=candidates.filter(e=>e.mode!=='online' && e.state.toLowerCase()==='andhra pradesh');
    fallback=!local.length;
    candidates=fallback?candidates.filter(e=>e.mode==='online'):local;
  } else if(mission==='mapped') candidates=candidates.filter(e=>e.point);
  else if(mission==='online') candidates=candidates.filter(e=>e.mode==='online');
  candidates.sort((a,b)=>Date.parse(a.end)-Date.parse(b.end));
  const stamp=new Date(snapshot.checked);
  const stale=Date.now()-stamp.getTime()>3600000;
  element('atlasTime').textContent=(refreshFailed||stale?'Last available check':'Source checked')+' · '+stamp.toLocaleString()+' · Unstop';
  element('scoutReport').textContent=(fallback?'No matching AP listing. Showing online alternatives. ':'')+
    candidates.length+' open listings · '+candidates.filter(e=>e.point).length+' mapped · earliest end first';
  const list=element('eventList');
  const signature=JSON.stringify(candidates);
  if(signature===previousResults)return;
  previousResults=signature;
  const scroll=list.scrollTop;
  const focused=document.activeElement;
  const focusedUrl=focused?.closest('.event-card')?.dataset.url;
  list.replaceChildren();markers.clearLayers();
  groups=new Map();
  for(const e of candidates){
    const key=cityKey(e);
    if(key){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);}
    const card=node('article','');card.className='event-card'+(key && selectedCity===key?' active':'');
    card.dataset.city=key || '';
    card.dataset.url=e.url;
    card.append(node('em',e.mode==='online'?'ONLINE':e.mode.toUpperCase()+' · '+(e.city||e.state||'Location pending')),node('h3',e.title),node('p',e.host+' · Ends '+date(e.end)));
    if(key){
      const button=node('button','Locate');
      button.onclick=()=>{
        map.setView(e.point,8,{animate:!reducedMotion.matches});
        selectCity(key);
        if(smallScreen.matches){
          element('cityListings').focus({preventScroll:true});
          element('citySheet').scrollIntoView({block:'center',behavior:reducedMotion.matches?'instant':'smooth'});
        }
      };card.append(button);
    }
    const link=node('a','View listing ↗');link.href=e.url;card.append(link);list.append(card);
  }
  if(!candidates.length){
    list.append(node('p','No open listings match this search.'));
    const clear=node('button','Clear filters');
    clear.onclick=()=>{
      element('mission').value='all';element('atlasSearch').value='';
      changeObjective();element('atlasSearch').focus();
    };
    list.append(clear);
  }
  for(const [key,events] of groups){
    const first=events[0];
    const icon=L.divIcon({className:'city-marker',html:String(events.length),iconSize:[26,26]});
    const marker=L.marker(first.point,{icon,eventCount:events.length,title:first.city+' · '+events.length+' listings'}).addTo(markers);
    marker.bindTooltip(node('span',first.city+' · '+events.length));
    marker.on('click',()=>{selectCity(key);});
  }
  selectCity(selectedCity);
  list.scrollTop=scroll;
  if(focusedUrl){
    const card=[...list.children].find(c=>c.dataset.url===focusedUrl);
    (card?.querySelector(focused.tagName)||list).focus({preventScroll:true});
  }
}
function changeObjective(){
  saveView();selectCity('');element('eventList').scrollTop=0;
  if(element('mission').value==='ap')map.fitBounds([[12.5,76.5],[19.5,85]]);
  else map.fitBounds(countryBounds);
  render();
}
element('mission').onchange=changeObjective;
element('atlasSearch').oninput=()=>{saveView();selectCity('');element('eventList').scrollTop=0;render();};
if(element('mission').value==='ap') map.fitBounds([[12.5,76.5],[19.5,85]]);
const remote='https://raw.githubusercontent.com/Dineshjnld/India/main/web/hackathon-map.json';
async function refresh(){
  const sources=document.documentElement.hasAttribute('data-public')?[remote,'hackathon-map.json']:['hackathon-map.json'];
  for(const url of sources){
    try {
      const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(10000)});
      if(!r.ok)continue;
      const data=await r.json();
      if(!Array.isArray(data.events)||!Date.parse(data.checked))continue;
      if(!snapshot || Date.parse(data.checked)>=Date.parse(snapshot.checked))snapshot=data;
      refreshFailed=url!==sources[0];render();return;
    } catch {}
  }
  refreshFailed=true;
  if(snapshot)render();else element('atlasTime').textContent='Feed unavailable. Retry shortly or browse the opportunity radar below.';
}
refresh();setInterval(()=>{if(!document.hidden)refresh();},60000);
