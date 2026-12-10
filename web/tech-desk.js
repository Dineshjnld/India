const byId = id => document.getElementById(id);
const category = byId('deskCategory');
const query = byId('deskQuery');
const list = byId('deskItems');
const make = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle:'medium'});
const contestTime = new Intl.DateTimeFormat('en-IN', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
let desk = {};
let cached = false;
function render() {
  const feed = desk[category.value];
  if (!feed) return;
  const needle = query.value.trim().toLowerCase();
  const contests = category.value === 'Competitions';
  const cards = feed.items.filter(item => (!contests || Date.parse(item.date)>Date.now()) &&
    [item.title,item.meta,item.detail,item.source].join(' ').toLowerCase().includes(needle));
  const expanded = new Set([...list.querySelectorAll('details[open]')].map(item=>item.dataset.url));
  list.replaceChildren();
  byId('deskStatus').textContent = cards.length+' results · '+(feed.delayed || cached?'Last available check':'Source checked')+
    (feed.checked?' · '+new Date(feed.checked).toLocaleString():' pending');
  for (const item of cards) {
    const details = make('details','');
    details.open = expanded.has(item.url);
    details.dataset.url = item.url;
    const summary = make('summary','');
    summary.append(make('strong',item.title),make('span',item.meta));
    const when = contests ? contestTime.format(new Date(item.date))+' IST' : dateFormat.format(new Date(item.date));
    const link = make('a',category.value==='Jobs'?'View role and apply ↗':'Open source listing ↗');
    link.href = item.url;
    details.append(summary,make('small',item.source+' · '+(contests?'Starts ':'')+when),make('p',item.detail),link);
    list.append(details);
  }
  if (!cards.length) list.append(make('p',needle?'No matches. Try a broader search.':'No current listings from this source.'));
}
category.onchange = ()=>{query.value='';render();};
query.oninput = render;
async function refresh() {
  const files = ['tech-desk.json'];
  if (document.documentElement.hasAttribute('data-public'))
    files.unshift('https://raw.githubusercontent.com/Dineshjnld/India/main/web/tech-desk.json');
  for (const url of files) {
    try {
      const res = await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(8000)});
      if (!res.ok) continue;
      const data = await res.json();
      const fallback = url !== files[0];
      if (fallback && Object.keys(desk).length) return;
      if (JSON.stringify(desk)!==JSON.stringify(data) || cached!==fallback) {
        desk=data;cached=fallback;render();
      }
      return;
    } catch {}
  }
  byId('deskStatus').textContent='Refresh unavailable. Try again later.';
}
refresh();
setInterval(()=>{if(!document.hidden)refresh();},300000);
