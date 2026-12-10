export function startPublic({get,showFeed,setProjects}) {
  const repo = 'https://github.com/Dineshjnld/India';
  const issueLink = (title,body) => repo + '/issues/new?' + new URLSearchParams({title,body});
  const template = 'Region: Andhra Pradesh or India-wide\nSkills: \n\nWho experiences this problem?\n\nFirst contribution:\n\nAcceptance criterion:';
  document.getElementById('post').addEventListener('click', () => location.assign(issueLink('[Problem] ',template)));
  let briefs = null;
  let issues = null;
  let headlines = {items:[],checked:null};

  async function loadBriefs() {
    const starters = await get('briefs.json');
    briefs = starters.map((b,i) => ({...b,id:'starter-' + i,action:'Start this brief on GitHub ↗',
      url:issueLink('[Problem] ' + b.title, 'Region: ' + b.region + '\nSkills: ' + b.skills + '\n\n' + b.goal +
        '\n\nFirst contribution: ' + b.task)}));
    setProjects([...(issues || []), ...briefs]);
  }

  async function loadIssues() {
    const rows = await get('https://api.github.com/repos/Dineshjnld/India/issues?state=open&sort=updated&per_page=100');
    issues = rows.filter(i => !i.pull_request && (i.number === 1 || i.title.startsWith('[Problem]'))).map(i => ({
      id:i.number,title:i.title.replace(/^\[Problem\]\s*/,''),url:repo + '/issues/' + i.number,author:i.user?.login,
      region:/^Region:[ \t]*Andhra Pradesh\s*$/im.test(i.body || '') ? 'Andhra Pradesh' : 'India-wide',
      skills:i.body?.match(/^Skills:[ \t]*([^\r\n]+)$/im)?.[1]?.trim() || '',goal:i.body || i.title,
      task:'Join the issue discussion and share your next step.'
    }));
    setProjects([...issues, ...(briefs || [])]);
  }

  async function refreshBoard() {
    const [local,remote] = await Promise.allSettled([briefs ? Promise.resolve() : loadBriefs(), loadIssues()]);
    let status = 'GitHub board checked at ' + new Date().toLocaleTimeString() + '.';
    if (remote.status === 'rejected') status = issues ? 'GitHub unavailable. Showing the last board update.' :
      'GitHub unavailable.' + (briefs ? ' Showing starter briefs.' : '');
    if (local.status === 'rejected') status += ' Starter briefs could not be loaded.';
    if (!briefs && !issues) document.getElementById('boardCount').textContent = 'No board data available.';
    document.getElementById('status').textContent = status;
  }

  async function news() {
    try {
      const base = 'https://hacker-news.firebaseio.com/v0/';
      const ids = await get(base + 'topstories.json');
      const stories = await Promise.all(ids.slice(0,5).map(id => get(base + 'item/' + id + '.json')));
      headlines = {items:stories.filter(Boolean).map(s => ({title:s.title,source:'Hacker News · ' + s.score + ' points',
        url:'https://news.ycombinator.com/item?id=' + s.id})), checked:Date.now()/1000};
      showFeed('headlines',{...headlines,status:'Source checked'});
    } catch {
      showFeed('headlines',{...headlines,status:headlines.checked ? 'Source unavailable · last successful check' : 'Hacker News is temporarily unavailable.'});
    }
  }
  document.getElementById('connection').textContent = 'Public board';
  showFeed('hackathons',{items:[{title:'Open hackathons matching India',source:'Devpost',url:'https://devpost.com/hackathons?search=India'}],status:'Organizer directory'});
  showFeed('contests',{items:[{title:'View upcoming rounds and registration',source:'Codeforces',url:'https://codeforces.com/contests'}],status:'Organizer calendar'});
  refreshBoard();
  news();
  setInterval(() => {if (!document.hidden) {refreshBoard(); news();}}, 120000);
}
