// Pull the first link out of a pasted text or email. Bare domains get http:// added.
export function extractUrl(text) {
  const t = text || '';
  const m = t.match(/\bhttps?:\/\/[^\s<>"')]+/i) || t.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"')]*)?/i);
  if (!m) return null;
  return m[0].startsWith('http') ? m[0] : 'http://' + m[0];
}
