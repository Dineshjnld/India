export function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function matchesWords(value, search) {
  const haystack = value.toLocaleLowerCase();
  return search.trim().toLocaleLowerCase().split(/\s+/).every(word => haystack.includes(word));
}

export function sourceLink(label, url, className = '') {
  let valid = false;
  try { valid = new URL(url).protocol === 'https:'; } catch {}
  const link = element(valid ? 'a' : 'span', label, className);
  if (valid) link.href = url;
  return link;
}

// Refreshing a feed should leave an open card and its keyboard focus in place.
export function replaceDetails(container, entries) {
  const open = new Set(Array.from(container.querySelectorAll('details[open]'), node => node.dataset.key));
  const focus = container.contains(document.activeElement) ? document.activeElement : null;
  const key = focus?.closest('details')?.dataset.key;
  for (const node of entries) {
    if (node.tagName === 'DETAILS') node.open = open.has(node.dataset.key);
  }
  container.replaceChildren(...entries);
  const current = key && entries.find(node => node.dataset.key === key);
  if (current) current.querySelector(focus.tagName.toLowerCase())?.focus({preventScroll:true});
}

export function emptyNotice(title, body) {
  const box = element('div', '', 'desk-empty');
  box.append(element('strong', title), element('p', body));
  return box;
}
