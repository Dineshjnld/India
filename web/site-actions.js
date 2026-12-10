// Recognize explicit site destinations. Other requests go to the map scout.
export function siteAction(prompt) {
  let text = prompt.trim().replace(/[.?!]+$/, '').replace(/\s+/g, ' ');
  if (prompt.trim() === '?' || /^(?:help|show (?:scout )?commands|what can you do)$/i.test(text)) return {kind: 'help'};
  if (/^(?:brief me|(?:show|give me)(?: a)? briefing|briefing)$/i.test(text)) return {kind: 'briefing'};
  text = text.replace(/^(?:please )?(?:could|would|can) you\s+/i, '');
  text = text.replace(/^(?:please\s+)?(?:(?:take me|go|jump|navigate) to|look for|open|show(?: me)?|find(?: me)?|search(?: for)?|browse|list|explore|read)\s+/i, '').replace(/^(?:the|all|some)\s+/i, '');
  const destinations = [
    [/^(?:contributor )?field guide$|^knowledge$|^contributor guides?$/i, 'knowledge'],
    [/^(?:opportunity radar|organizer directories|calendars(?: and open calls)?)$/i, 'opportunities'],
    [/^(?:developer headlines|headlines|hacker news)$/i, 'news'],
    [/^(?:tech(?:nology)? desk|reading room)$/i, 'tech-desk'],
  ];
  for (const [pattern, id] of destinations) if (pattern.test(text)) return {kind: 'section', id};
  const leading = /^(tech(?:nology)? jobs?|jobs?|roles?|research(?: papers?)?|papers?|contests?|competitions?|developer news|dev news|developer stories|project board|projects?|briefs?)\b\s*(.*)$/i.exec(text);
  // "Python jobs in Bengaluru" carries both a skill and a location to the desk.
  const trailing = !leading && !/\b(?:atlas|map|hackathons?|events?)\b/i.test(text) &&
    /^(.{1,65}?)\s+(jobs?|roles?|research papers?|papers?|contests?|competitions?|projects?)\b\s*(.*)$/i.exec(text);
  if (!leading && !trailing) return null;
  const topic = (leading ? leading[1] : trailing[2]).toLowerCase();
  const tail = (leading ? leading[2] : trailing[3]).replace(/^(?:about|on|in|for|matching|with|related to)\s+/i, '').trim();
  let query = (trailing ? trailing[1] + ' ' + tail : tail).trim();
  if (/^(?:projects?|briefs?)/.test(topic)) {
    let region = 'All regions';
    query = query.replace(/(?:^|\s+)(?:in\s+|from\s+)?(Andhra Pradesh|India-wide)(?=$|\s)/i, (_, name) => {
      region = /andhra/i.test(name) ? 'Andhra Pradesh' : 'India-wide';
      return ' ';
    }).trim().replace(/^(?:about|on|with|for)\s+/i, '').trim();
    return {kind: 'projects', region, query};
  }
  const category = /job|role/.test(topic) ? 'Jobs' : /contest|competition/.test(topic) ? 'Competitions'
    : /research|paper/.test(topic) ? 'Research' : 'Developer news';
  return {kind: 'desk', category, query};
}
