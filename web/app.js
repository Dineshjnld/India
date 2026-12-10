const $ = id => document.getElementById(id);
$('source').href='https://github.com/Dineshjnld/India';
let projects = [];
function el(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function render() {
  const query = $('search').value.trim().toLowerCase();
  const region = $('region').value;
  const visible = projects.filter(p => (region === 'All regions' || p.region === region) &&
    [p.title,p.skills,p.region,p.goal].join(' ').toLowerCase().includes(query));
  const board = $('board');
  const expanded = new Set([...board.querySelectorAll('details[open]')].map(d=>d.dataset.key));
  board.replaceChildren();
  for (const p of visible) {
    const card = el('details','');
    const summary = el('summary','');
    const meta = el('span',[p.author ? p.author : 'Starter brief',p.region,p.skills].filter(Boolean).join(' · '));
    meta.className = 'meta';
    summary.append(el('strong',p.title),meta);
    card.dataset.key = p.id;
    card.open = expanded.has(String(p.id));
    card.append(summary,el('p',p.goal),el('b','First contribution'),el('p',p.task));
    for (const note of p.notes || []) {
      card.append(el('p',note.author+' · '+note.body));
    }
    const action = el('button','Add contribution');
    action.onclick = () => {
      if (p.url) location.assign(p.url);
      else openEditor(p.id);
    };
    if (p.url) action.textContent='Discuss on GitHub ↗';
    card.append(action);
    board.append(card);
  }
  if (!visible.length) board.append(el('p','No projects match these filters.'));
}
$('search').oninput = render;
$('region').onchange = render;
render();
async function get(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw Error(response.status);
  return response.json();
}
async function drawMap() {
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const rings = await get('basemap.json');
  function paint() {
    const {width:w,height:h} = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    canvas.width=w*dpr; canvas.height=h*dpr; ctx.scale(dpr,dpr);
    const s = h/31;
    const xy = (x,y)=>[w*.52+(x-80)*s*.95,h*.55-(y-21)*s];
    ctx.lineWidth=.7; ctx.strokeStyle='#537762';ctx.fillStyle='#2b5543';
    for(const ring of rings) {
      ctx.beginPath();ring.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](...xy(x,y)));ctx.closePath();ctx.fill();ctx.stroke();
    }
    ctx.fillStyle='#83a48a';
    for(let x=4;x<w;x+=12) for(let y=4;y<h;y+=12) ctx.fillRect(x,y,1,1);
    const [x,y]=xy(80.52,16.54);
    ctx.strokeStyle='#b2dc7c';ctx.fillStyle='#d8fb98';
    for(const r of [14,28,42]){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();}
    ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.font='12px monospace';ctx.fillText('AMARAVATI',x+12,y-7);
  }
  new ResizeObserver(paint).observe(canvas);paint();
}
let activeProject;
let requestId;
function openEditor(id) {
  activeProject=id;
  requestId=crypto.randomUUID();
  const form=$('entry');
  form.reset();
  $('projectFields').hidden=Boolean(id);
  for(const field of ['title','skills','task']) form.elements[field].required=!id;
  $('formTitle').textContent=id?'Add a contribution':'Post a problem';
  $('bodyLabel').textContent=id?'Progress, question, or pull request link':'Problem statement and intended outcome';
  $('formError').textContent='';
  $('editor').showModal();
}
$('post').onclick=()=>openEditor(null);
$('cancel').onclick=()=>$('editor').close();
$('entry').onsubmit=async event=>{
  event.preventDefault();
  const form=event.target;
  const button=form.querySelector('.primary');
  button.disabled=true;
  try {
    const data=Object.fromEntries(new FormData(form));
    const response=await fetch(activeProject?'/api/projects/'+activeProject+'/notes':'/api/projects',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,requestId})
    });
    if(!response.ok) throw Error(await response.text());
    $('editor').close();
  } catch(e) { $('formError').textContent=e.message; }
  finally { button.disabled=false; }
};
function showFeed(id,feed) {
  const target=$(id);
  target.replaceChildren();
  for(const item of feed.items) {
    const link=el('a','');link.className='row';link.href=item.url;
    link.append(el('em',item.source),el('strong',item.title));target.append(link);
  }
  target.append(el('small',feed.status+(feed.checked?' · '+new Date(feed.checked*1000).toLocaleTimeString():'')));
}
if (document.documentElement.hasAttribute('data-public')) {
  const {startPublic} = await import('./public.js');
  startPublic({get, showFeed, setProjects(items){projects=items;render();}});
} else {
const events=new EventSource('/api/events');
events.onmessage=event=>{
  const state=JSON.parse(event.data);
  projects=state.projects; render();
  showFeed('hackathons',state.hackathons);showFeed('headlines',state.news);showFeed('contests',state.contests);
  $('connection').textContent='Live';
  $('status').textContent='Live board · '+projects.length+' projects';
};
events.onerror=()=>{$('connection').textContent='Reconnecting';$('status').textContent='Disconnected · retrying automatically';};
}
drawMap().catch(()=>{});
