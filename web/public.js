export function startPublic({get,showFeed,setProjects}) {
  const repo='https://github.com/Dineshjnld/India';
  const issueLink=(title,body)=>repo+'/issues/new?'+new URLSearchParams({title,body});
  const template='Region: Andhra Pradesh or India-wide\nSkills: \n\nWho experiences this problem?\n\nFirst contribution:\n\nAcceptance criterion:';
  document.getElementById('post').onclick=()=>location.assign(issueLink('[Problem] ',template));

  async function refreshBoard() {
    const status=document.getElementById('status');
    try {
      const starters=await get('briefs.json');
      const briefs=starters.map((b,i)=>({...b,id:'starter-'+i,url:issueLink('[Problem] '+b.title,'Region: '+b.region+'\nSkills: '+b.skills+'\n\n'+b.goal+'\n\nFirst contribution: '+b.task)}));
      const issues=await get('https://api.github.com/repos/Dineshjnld/India/issues?state=open&sort=updated&per_page=100');
      const projects=issues.filter(i=>!i.pull_request && (i.number===1 || i.title.startsWith('[Problem]'))).map(i=>({
        id:i.number,title:i.title.replace(/^\[Problem\]\s*/,''),url:i.html_url,author:i.user.login,
        region:i.body?.match(/^Region:\s*(Andhra Pradesh|India-wide)/im)?.[1] || 'India-wide',
        skills:i.body?.match(/^Skills:[ \t]*(.+)$/im)?.[1] || '',goal:i.body || i.title,
        task:'Join the issue discussion and share your next step.'
      }));
      setProjects([...projects,...briefs]);
      status.textContent='GitHub board refreshed at '+new Date().toLocaleTimeString();
    } catch {status.textContent='Board refresh unavailable. Open the featured project to contribute on GitHub.';}
  }
  async function news() {
    try {
      const base='https://hacker-news.firebaseio.com/v0/';
      const ids=await get(base+'topstories.json');
      const stories=await Promise.all(ids.slice(0,5).map(id=>get(base+'item/'+id+'.json')));
      showFeed('headlines',{items:stories.filter(Boolean).map(s=>({title:s.title,source:'Hacker News · '+s.score+' points',url:'https://news.ycombinator.com/item?id='+s.id})),status:'Source checked',checked:Date.now()/1000});
    } catch {document.getElementById('headlines').textContent='Hacker News temporarily unavailable.';}
  }
  document.getElementById('connection').textContent='Public board';
  showFeed('hackathons',{items:[{title:'Open hackathons matching India ↗',source:'Devpost',url:'https://devpost.com/hackathons?search=India'}],status:'Organizer directory'});
  showFeed('contests',{items:[{title:'View upcoming rounds and registration ↗',source:'Codeforces',url:'https://codeforces.com/contests'}],status:'Organizer calendar'});
  refreshBoard();news();
  setInterval(()=>{if(!document.hidden){refreshBoard();news();}},120000);
}
