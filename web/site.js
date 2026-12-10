import {siteAction} from './site-actions.js';

const byId = id => document.getElementById(id);
const reply = byId('scoutReply');
const prompt = byId('scoutPrompt');

function visit(id) {
  const target = byId(id);
  if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({preventScroll: true});
  target.scrollIntoView({block: 'start'});
}

function setControl(id, value, eventName) {
  const control = byId(id);
  control.value = value;
  control.dispatchEvent(new Event(eventName, {bubbles: true}));
}

function brief() {
  const total = byId('totalOpen').textContent;
  if (total === '—') {
    reply.textContent = 'The map has no snapshot yet. Try again once the event totals appear.';
    return;
  }
  reply.textContent = total + ' open calls across the atlas. ' + byId('totalCities').textContent +
    ' cities have pins and ' + byId('totalOnline').textContent + ' calls are online.';
  const first = document.querySelector('#eventList .event-card');
  if (first) {
    const source = first.querySelector('a[href]');
    const title = first.querySelector('h3')?.textContent;
    if (!source || !title) return;
    const link = document.createElement('a');
    link.href = source.href;
    link.textContent = title;
    reply.append(' First to end in your current view: ', link, '.');
  } else {
    reply.append(' Your current filters have no matches.');
  }
}

byId('scoutForm').addEventListener('submit', event => {
  const action = siteAction(prompt.value);
  if (!action) return;
  event.preventDefault();
  if (action.kind === 'help') {
    reply.textContent = 'Try “Map Mumbai”, “Online events ending this week”, “Find research on language”, “Find projects about data”, “Open the field guide”, or “Brief me”.';
  } else if (action.kind === 'briefing') {
    brief();
  } else if (action.kind === 'desk') {
    setControl('deskCategory', action.category, 'change');
    setControl('deskQuery', action.query, 'input');
    reply.textContent = 'Opened ' + action.category.toLowerCase() + (action.query ? ' matching “' + action.query + '”.' : '.');
    visit('tech-desk');
  } else if (action.kind === 'projects') {
    setControl('region', action.region, 'change');
    setControl('search', action.query, 'input');
    reply.textContent = 'Opened the project board' + (action.query ? ' matching “' + action.query + '”' : '') + '.';
    visit('projects');
  } else {
    reply.textContent = 'Opened ' + byId(action.id).querySelector('h2').textContent + '.';
    visit(action.id);
  }
}, {capture: true});

let shareTimer;
byId('shareMap').addEventListener('click', async () => {
  const url = new URL(location.href);
  url.hash = 'live-map';
  const label = byId('shareMap').querySelector('span');
  clearTimeout(shareTimer);
  try {
    await navigator.clipboard.writeText(url.href);
    byId('shareFallback').hidden = true;
    label.textContent = 'Link copied';
    byId('shareStatus').textContent = 'Map link copied with the current filters.';
  } catch {
    byId('shareUrl').value = url.href;
    byId('shareFallback').hidden = false;
    byId('shareUrl').focus();
    byId('shareUrl').select();
  }
  shareTimer = setTimeout(() => {label.textContent = 'Copy map link'; byId('shareStatus').textContent = '';}, 2400);
});
byId('closeShare').addEventListener('click', () => {
  byId('shareFallback').hidden = true;
  byId('shareMap').focus();
});

function askScout() {
  byId('atlas-scout').scrollIntoView({block: 'center'});
  prompt.focus({preventScroll: true});
  prompt.select();
}
byId('askScout').addEventListener('click', askScout);
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey || document.querySelector('dialog[open]') ||
      event.target.closest('input, select, textarea, [contenteditable]')) return;
  event.preventDefault();
  askScout();
});

const nav = [...document.querySelectorAll('.main-nav a')];
let scheduled = false;
function updateNav() {
  scheduled = false;
  const threshold = document.querySelector('.masthead').offsetHeight + 40;
  const atBottom = innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const current = atBottom ? nav[nav.length - 1] :
    nav.filter(link => byId(link.hash.slice(1)).getBoundingClientRect().top <= threshold).pop() || nav[0];
  for (const link of nav) {
    if (link === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
function scheduleNav() {
  if (!scheduled) { scheduled = true; requestAnimationFrame(updateNav); }
}
window.addEventListener('scroll', scheduleNav, {passive: true});
window.addEventListener('resize', scheduleNav);
window.addEventListener('pageshow', scheduleNav);
