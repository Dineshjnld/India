import {element, emptyNotice, matchesWords, replaceDetails, sourceLink} from './desk-ui.js';

const byId = id => document.getElementById(id);
const category = byId('deskCategory');
const query = byId('deskQuery');
const list = byId('deskItems');
const more = byId('deskMore');
const buttons = document.querySelectorAll('.desk-switches [data-category]');
const stamp = new Intl.DateTimeFormat('en-IN', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const shortDate = new Intl.DateTimeFormat('en-IN', {dateStyle:'medium',timeZone:'Asia/Kolkata'});
const actions = {Jobs:'View role and apply',Competitions:'View contest',Research:'Read paper','Developer news':'Read article'};
const step = 6;
let visible = step;
let desk;
let unavailable = false;

function listing(item, index) {
  const card = element('details', '', 'desk-listing');
  card.dataset.key = item.url;
  const summary = element('summary');
  const number = element('span', String(index + 1).padStart(2, '0'), 'desk-index');
  number.setAttribute('aria-hidden', 'true');
  const name = element('span', '', 'listing-name');
  name.append(element('strong', item.title), element('span', item.meta, 'listing-meta'));
  summary.append(number, name);
  const body = element('div', '', 'listing-body');
  const date = Date.parse(item.date);
  const when = Number.isFinite(date)
    ? (category.value === 'Competitions' ? 'Starts ' + stamp.format(date) + ' IST' : shortDate.format(date))
    : '';
  body.append(element('small', [item.source, when].filter(Boolean).join(' · ')), element('p', item.detail),
    sourceLink(actions[category.value] + ' ↗', item.url, 'desk-text-link'));
  card.append(summary, body);
  return card;
}

function render() {
  const kind = category.value;
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.category === kind));
  const feed = desk?.[kind];
  if (!feed) {
    byId('deskStatus').textContent = unavailable ? 'Source unavailable' : 'Checking listings…';
    list.replaceChildren(...(unavailable ? [emptyNotice('Listings could not be loaded', 'Try again later. Other sections are still available.')] : []));
    more.hidden = true;
    return;
  }
  const rows = feed.items.filter(item => (kind !== 'Competitions' || Date.parse(item.date) > Date.now()) &&
    matchesWords([item.title,item.meta,item.detail,item.source].join(' '), query.value));
  const count = Math.min(rows.length, visible);
  const checked = Date.parse(feed.checked);
  const state = unavailable || feed.delayed ? 'Last available check' : 'Source checked';
  const status = rows.length > count ? 'Showing ' + count + ' of ' + rows.length :
    rows.length + (rows.length === 1 ? ' listing' : ' listings');
  byId('deskStatus').textContent = status + ' · ' + (Number.isFinite(checked)
    ? state + ' ' + stamp.format(checked) + ' IST' : 'Awaiting a successful source check');
  const cards = rows.slice(0, count).map(listing);
  if (!count) cards.push(query.value.trim()
    ? emptyNotice('No matching listings', 'Try another topic, clear your search or choose a different category.')
    : emptyNotice('No current listings', 'Check another category or return after the next source update.'));
  replaceDetails(list, cards);
  more.hidden = count >= rows.length;
  more.textContent = 'Show ' + Math.min(step, rows.length - count) + ' more';
}
category.addEventListener('change', () => {query.value = ''; visible = step; render();});
for (const button of buttons) button.addEventListener('click', () => {
  if (category.value === button.dataset.category) return;
  category.value = button.dataset.category;
  category.dispatchEvent(new Event('change', {bubbles:true}));
});
query.addEventListener('input', () => {visible = step; render();});
more.addEventListener('click', () => {
  const start = visible;
  visible += step;
  render();
  list.children[start]?.querySelector('summary')?.focus();
});

async function refresh() {
  async function read(url) {
    const response = await fetch(url, {cache:'no-cache',signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw Error(response.status);
    const data = await response.json();
    if (!Object.keys(actions).every(kind => Array.isArray(data[kind]?.items))) throw Error('Incomplete snapshot');
    return data;
  }
  const isPublic = document.documentElement.hasAttribute('data-public');
  if (isPublic && !desk) {
    read('tech-desk.json').then(data => {
      if (!desk) { desk = data; unavailable = true; render(); }
    }).catch(() => {});
  }
  try {
    desk = await read(isPublic ? 'https://raw.githubusercontent.com/Dineshjnld/India/main/web/tech-desk.json' : 'tech-desk.json');
    unavailable = false;
  } catch { unavailable = true; }
  render();
}
refresh();
setInterval(() => {if (!document.hidden) refresh();}, 300000);
