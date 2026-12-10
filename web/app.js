import {element, emptyNotice, matchesWords, replaceDetails, sourceLink} from './desk-ui.js';

const $ = id => document.getElementById(id);
const isPublic = document.documentElement.hasAttribute('data-public');
$('source').href = 'https://github.com/Dineshjnld/India';
let projects;

function projectCard(p) {
  const card = element('details', '', 'board-card');
  card.dataset.key = String(p.id);
  const summary = element('summary');
  const heading = element('span', '', 'listing-name');
  heading.append(element('span', p.region || 'India-wide', 'region-tag'), element('strong', p.title),
    element('span', p.skills || p.author || 'Community project', 'listing-meta'));
  summary.append(heading);
  const body = element('div', '', 'board-body');
  body.append(element('p', p.goal), element('h4', 'First contribution'), element('p', p.task));
  const notes = p.notes || [];
  if (notes.length) {
    body.append(element('h4', 'Contributions'));
    const log = element('ul', '', 'board-notes');
    for (const note of notes) {
      const li = element('li');
      li.append(element('strong', note.author), element('p', note.body));
      log.append(li);
    }
    body.append(log);
  }
  if (p.url) body.append(sourceLink(p.action || 'Discuss on GitHub ↗', p.url, 'desk-text-link'));
  else {
    const action = element('button', 'Add contribution', 'board-action');
    action.type = 'button';
    action.addEventListener('click', () => openEditor(p.id));
    body.append(action);
  }
  if (p.author) body.append(element('small', 'Submitted by ' + p.author, 'board-author'));
  card.append(summary, body);
  return card;
}

function render() {
  if (!projects) return;
  const region = $('region').value;
  const needle = $('search').value;
  const visible = projects.filter(p => (region === 'All regions' || p.region === region) &&
    matchesWords([p.title,p.skills,p.region,p.goal,p.task,p.author].join(' '), needle));
  $('boardCount').textContent = visible.length + (visible.length === 1 ? ' project' : ' projects') +
    (region === 'All regions' ? ' across all regions' : ' in ' + region);
  const entries = visible.map(projectCard);
  if (!entries.length) entries.push(projects.length ? emptyNotice('No matching projects',
    'Clear the search or choose another region to see more briefs.') :
    emptyNotice('The board is empty', 'Post a problem to start a project.'));
  replaceDetails($('board'), entries);
}
function setProjects(items) {
  if (JSON.stringify(items) === JSON.stringify(projects)) return;
  projects = items;
  render();
}
$('search').addEventListener('input', render);
$('region').addEventListener('change', render);

async function get(url) {
  const response = await fetch(url, {signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw Error(response.status);
  return response.json();
}
let activeProject;
let requestId;
function openEditor(id) {
  activeProject = id;
  requestId = crypto.randomUUID();
  const form = $('entry');
  form.reset();
  $('projectFields').hidden = Boolean(id);
  for (const field of ['title','skills','task']) form.elements[field].required = !id;
  $('formTitle').textContent = id ? 'Add a contribution' : 'Start a project';
  $('bodyLabel').textContent = id ? 'Progress, question or pull request link' : 'Problem statement and intended outcome';
  $('formError').textContent = '';
  $('editor').showModal();
}
$('cancel').addEventListener('click', () => $('editor').close());
$('entry').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector('.primary');
  const id = requestId;
  button.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    const response = await fetch(activeProject ? '/api/projects/' + activeProject + '/notes' : '/api/projects', {
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,requestId:id})
    });
    if (!response.ok) throw Error(await response.text());
    if (id === requestId) $('editor').close();
  } catch (error) { if (id === requestId) $('formError').textContent = error.message || 'Could not publish. Please retry.'; }
  finally { button.disabled = false; }
});
const lastFeeds = new Map();
function showFeed(id, feed) {
  const signature = JSON.stringify(feed);
  if (lastFeeds.get(id) === signature) return;
  lastFeeds.set(id, signature);
  const target = $(id);
  const activeUrl = target.contains(document.activeElement) ? document.activeElement.href : null;
  const rows = feed.items.map(item => {
    const link = sourceLink('', item.url, 'feed-row');
    link.append(element('span', item.source), element('strong', item.title));
    return link;
  });
  const status = feed.status + (feed.checked ? ' · ' + new Date(feed.checked * 1000).toLocaleString() : '');
  target.replaceChildren(...rows, element('small', status, 'desk-footnote'));
  if (activeUrl) rows.find(row => row.href === activeUrl)?.focus({preventScroll:true});
}

if (isPublic) {
  const {startPublic} = await import('./public.js');
  startPublic({get, showFeed, setProjects});
} else {
  $('post').addEventListener('click', () => openEditor(null));
  const events = new EventSource('/api/events');
  events.onmessage = event => {
    const state = JSON.parse(event.data);
    setProjects(state.projects);
    showFeed('hackathons',state.hackathons);
    showFeed('headlines',state.news);
    showFeed('contests',state.contests);
    $('connection').textContent = 'Live';
    $('status').textContent = 'Connected to the live community board.';
  };
  events.onerror = () => {
    $('connection').textContent = 'Reconnecting';
    $('status').textContent = 'Board disconnected. Reconnecting automatically…';
    if (!projects) $('boardCount').textContent = 'Waiting for the board to connect…';
  };
}
