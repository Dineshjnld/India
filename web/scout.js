const day = 86400000;
const modes = {
  online: /\b(?:online|virtual|remote)\b/,
  hybrid: /\bhybrid\b/,
  offline: /\boffline\b/,
  inperson: /\bin[- ]person\b|\bon[- ]?site\b/,
  mapped: /\b(?:mapped|with (?:map )?pins?|on (?:the )?map)\b/
};

const fold = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/\b(?:bengaluru|bangalore)\b/g, 'bangalore')
  .replace(/\b(?:gurugram|gurgaon)\b/g, 'gurgaon')
  .replace(/\b(?:orissa|odisha)\b/g, 'odisha');

export function parseRequest(input) {
  let text = input.toLowerCase().trim().replace(/[?!.,]+$/g, '').replace(/^(?:please\s+)?(?:can|could|would) you\s+/, '').trim();
  if (!text) return {hint:'Try “Map Mumbai” or “Online events ending in 7 days”.'};
  if (/^(?:(?:please )?(?:clear|reset|remove)(?: (?:all|my|the|map|search|atlas|filters?))*|show (?:all|everything)|start over)$/.test(text))
    return {mission:'all', query:'', days:0, reset:true};
  if (/\b(?:near me|my location|nearby)\b/.test(text))
    return {hint:'Name a city or state, for example “Map Mumbai”.'};
  if (/\b(?:register me|sign me up|apply for me|contact the organizer)\b/.test(text))
    return {hint:'I can find listings. Open the organizer’s page to register or get in touch.'};

  let days = 0;
  const ranges = [
    [1, /\b(?:in |within |over )?(?:the )?(?:next )?(?:24 (?:hours?|hrs?)|1 day)\b/],
    [7, /\b(?:(?:in |within |over )?(?:the )?(?:next )?(?:7|seven) days|this week|next week|(?:closing|ending) soon)\b/],
    [30, /\b(?:(?:in |within |over )?(?:the )?(?:next )?(?:30|thirty) days|next month|this month)\b/]
  ];
  for (const [n, re] of ranges) if (re.test(text)) {days = n; text = text.replace(re, ' '); break;}
  if (/\b(?:tomorrow|yesterday|today|before|after|\d+ days?)\b/.test(text))
    return {hint:'I can filter event end times over the next 24 hours, 7 days, or 30 days.'};

  let mission = 'all';
  for (const [key, re] of Object.entries(modes)) if (re.test(text)) {
    mission = key;
    text = text.replace(re, ' ');
    break;
  }
  const ap = /\b(?:andhra pradesh|ap)\b/;
  if (ap.test(text)) {
    if (mission === 'all') {mission = 'ap'; text = text.replace(ap, ' ');}
    else text = text.replace(ap, 'Andhra Pradesh');
  }
  const keywords = part => part.replace(/\b(?:show|find|search|for|near|in|around|at|from|me|list|map|locate|explore|browse|all|open|calls?|opportunit(?:y|ies)|hackathons?|events?|listings?|ending|ends?|closing|closes?|within|the|next|please)\b/gi, ' ')
    .replace(/\s+/g,' ').trim();
  const query = keywords(text);
  const place = keywords(text.match(/\b(?:map|locate|near|around|in)\s+(.+)$/i)?.[1] || '');
  return {mission, query, days, ...(place && {place})};
}

export function validEvents(data) {
  if (!Array.isArray(data?.events) || !Number.isFinite(Date.parse(data.checked))) throw Error('Invalid snapshot');
  return data.events.filter(e => e && typeof e.title === 'string' && e.title.trim() &&
    typeof e.url === 'string' && /^https:\/\/unstop\.com\/hackathons\/[A-Za-z0-9]/.test(e.url) &&
    Number.isFinite(Date.parse(e.end))).map(e => ({
      title:e.title, end:e.end, url:e.url, host:typeof e.host === 'string' ? e.host : '',
      city:typeof e.city === 'string' ? e.city : '', state:typeof e.state === 'string' ? e.state : '',
      mode:['online','offline','hybrid'].includes(e.mode) ? e.mode : 'unspecified',
      point:e.mode !== 'online' && Array.isArray(e.point) && e.point.length === 2 && e.point.every(Number.isFinite) &&
        Math.abs(e.point[0]) <= 90 && Math.abs(e.point[1]) <= 180 ? e.point : null
    }));
}

export function filterEvents(events, {mission='all', query='', days=0, place=''}, now=Date.now()) {
  const open = events.filter(e => Date.parse(e.end) > now);
  const words = fold(query).split(/\s+/).filter(Boolean);
  const locationWords = fold(place).split(/\s+/).filter(Boolean);
  let items = open.filter(e => {
    if (days && Date.parse(e.end) > now + days * day) return false;
    if (locationWords.length) {
      const area = fold(e.city+' '+e.state);
      if (!locationWords.every(word => area.includes(word))) return false;
    }
    const indexed = fold([e.title,e.host,e.city,e.state].join(' '));
    return words.every(word => indexed.includes(word));
  });
  let fallback = false;
  if (mission === 'ap') {
    const local = items.filter(e => e.mode !== 'online' && fold(e.state) === 'andhra pradesh');
    fallback = !local.length;
    items = fallback ? items.filter(e => e.mode === 'online') : local;
  } else if (mission === 'mapped') items = items.filter(e => e.point);
  else if (mission === 'inperson') items = items.filter(e => ['hybrid','offline'].includes(e.mode));
  else if (['online','offline','hybrid'].includes(mission)) items = items.filter(e => e.mode === mission);
  items.sort((a,b) => Date.parse(a.end) - Date.parse(b.end) || a.title.localeCompare(b.title));
  return {open,items,fallback};
}
