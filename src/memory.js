// Scam memory: "this looks like N scams I've seen before".
// Local JSON fingerprint store with token similarity (always works).
// TODO: mirror to Pinecone via the Sprites connector (/indexes/<idx>/vectors/upsert + /query).
import fs from 'node:fs';
import path from 'node:path';

const FILE = path.join(process.env.BAIT_DATA || 'data', 'memory.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return [];
  }
}
function save(items) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(items.slice(-2000)));
}

function tokens(det) {
  const words = `${det.title} ${det.text_sample}`.toLowerCase().match(/[a-z]{4,}/g) || [];
  const hosts = [
    ...(det.domains || []),
    ...det.exfil.map((e) => {
      try {
        return new URL(e.url).hostname;
      } catch {
        return '';
      }
    }),
  ];
  return new Set([...words.slice(0, 300), ...hosts.map((h) => 'host:' + h)]);
}

function jaccard(a, b) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

export function recallAndRemember(scanId, det, label) {
  const items = load();
  const mine = tokens(det);
  const similar = items
    .map((it) => ({ id: it.id, title: it.title, label: it.label, sim: jaccard(mine, new Set(it.tokens)) }))
    .filter((x) => x.sim >= 0.25)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 5);
  items.push({ id: scanId, title: det.title, label, tokens: [...mine], at: Date.now() });
  save(items);
  return { similar, total_known: items.length - 1 };
}
