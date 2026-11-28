// BAIT HQ: web app + API. Runs on the bait-hq Sprite (port 8080), never restored.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { detonate, chamberInfo } from './chamber.js';
import { judge } from './verdict.js';
import { recallAndRemember } from './memory.js';
import { uncleReply } from './uncle.js';
import { gatewayStatus } from './gateway.js';
import { aiHealth } from './llm.js';
import { labRouter, testMessages } from './lab.js';
import { extractUrl } from './extract.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.BAIT_DATA || path.join(here, '..', 'data');
const SCANS = path.join(DATA, 'scans');
fs.mkdirSync(SCANS, { recursive: true });

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(here, '..', 'public')));
app.use('/lab', labRouter);

const save = (s) => fs.writeFileSync(path.join(SCANS, s.id + '.json'), JSON.stringify(s));
const load = (id) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(SCANS, path.basename(id) + '.json'), 'utf8'));
  } catch {
    return null;
  }
};
const strip = (s) => {
  const { detonation, ...rest } = s;
  const d = detonation ? { ...detonation, screenshot_b64: undefined, after_submit_screenshot_b64: undefined } : null;
  return { ...rest, detonation: d };
};

// Cases still being worked on, so the background wipe and the verdict update the same object.
const live = new Map();

// The wipe finishes after the verdict; merge it into the latest copy of the case.
function trackRewind(id, promise) {
  Promise.resolve(promise)
    .then((rw) => {
      const s = live.get(id) || load(id);
      if (!s) return;
      s.rewind = rw;
      s.stages.push({ at: Date.now(), s: `chamber wiped in ${(rw.ms / 1000).toFixed(1)}s` });
      save(s);
    })
    .catch(() => {});
}

// The AI-written summary replaces the rules summary when it arrives.
function trackAi(id, promise) {
  Promise.resolve(promise)
    .then((r) => {
      const s = live.get(id) || load(id);
      if (!s) return;
      s.ai_pending = false;
      if (r?.explanation) {
        s.verdict.explanation = r.explanation;
        s.verdict.explanation_provider = r.explanation_provider;
        s.stages.push({ at: Date.now(), s: `summary written by ${r.explanation_provider}` });
      }
      if (r?.jev) s.verdict.jev = r.jev;
      save(s);
    })
    .catch(() => {
      const s = live.get(id) || load(id);
      if (s) {
        s.ai_pending = false;
        save(s);
      }
    });
}

app.get('/api/status', async (_req, res) => {
  res.json({
    chamber: chamberInfo(),
    connectors: await gatewayStatus(),
    ai: aiHealth,
    public_url: process.env.PUBLIC_URL || null,
  });
});

app.get('/api/test-messages', (_req, res) =>
  res.json(testMessages(process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 8080}`))
);

app.post('/api/scan', (req, res) => {
  const message = String(req.body?.message || '').slice(0, 5000);
  const url = extractUrl(message);
  if (!url) return res.status(400).json({ error: 'No link found in that message.' });
  const scan = {
    id: crypto.randomBytes(5).toString('hex'),
    created: Date.now(),
    message,
    url,
    status: 'running',
    stages: [],
    uncle: [],
  };
  save(scan);
  live.set(scan.id, scan);
  res.json({ id: scan.id });

  (async () => {
    const stage = (s) => {
      scan.stages.push({ at: Date.now(), s });
      save(scan);
    };
    try {
      stage('received message, link extracted: ' + url);
      const { result, rewind } = await detonate(url, stage);
      scan.detonation = result;
      scan.rewind = { pending: true, mode: chamberInfo().mode };
      trackRewind(scan.id, rewind);
      stage('judging');
      const { verdict, ai } = judge(message, result);
      scan.verdict = verdict;
      scan.ai_pending = true;
      trackAi(scan.id, ai);
      scan.memory = recallAndRemember(scan.id, result, scan.verdict.label);
      scan.status = 'done';
      stage(`verdict: ${scan.verdict.label} (${scan.verdict.score}/100)`);
    } catch (e) {
      scan.status = 'error';
      scan.error = e.message;
      if (e.rewind) trackRewind(scan.id, e.rewind);
      stage('error: ' + e.message);
    }
    live.delete(scan.id);
  })();
});

app.get('/api/scans', (_req, res) => {
  const items = fs
    .readdirSync(SCANS)
    .filter((f) => f.endsWith('.json'))
    .map((f) => load(f.replace('.json', '')))
    .filter(Boolean);
  items.sort((a, b) => b.created - a.created);
  res.json(
    items
      .slice(0, 50)
      .map((s) => ({
        id: s.id,
        created: s.created,
        url: s.url,
        status: s.status,
        label: s.verdict?.label,
        score: s.verdict?.score,
        title: s.detonation?.title,
      }))
  );
});

app.get('/api/scans/:id', (req, res) => {
  const s = load(req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  res.json({
    ...strip(s),
    has_shot: Boolean(s.detonation?.screenshot_b64),
    has_shot2: Boolean(s.detonation?.after_submit_screenshot_b64),
  });
});

app.get('/api/scans/:id/shot/:n', (req, res) => {
  const s = load(req.params.id);
  const b64 = req.params.n === '2' ? s?.detonation?.after_submit_screenshot_b64 : s?.detonation?.screenshot_b64;
  if (!b64) return res.status(404).end();
  res.type('jpeg').send(Buffer.from(b64, 'base64'));
});

app.post('/api/scans/:id/uncle', async (req, res) => {
  const s = load(req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  const text =
    String(req.body?.scammer || '')
      .slice(0, 2000)
      .trim() || s.message;
  s.uncle = s.uncle || [];
  s.uncle.push({ from: 'scammer', text, at: Date.now() });
  const reply = await uncleReply(s.uncle);
  s.uncle.push({ from: 'uncle', text: reply.text, provider: reply.provider, at: Date.now() });
  save(s);
  res.json({ uncle: s.uncle });
});

// Cases left "running" by a restart can never finish; close them out.
for (const f of fs.readdirSync(SCANS).filter((f) => f.endsWith('.json'))) {
  const s = load(f.replace('.json', ''));
  if (s?.status === 'running') {
    s.status = 'error';
    s.error = 'Interrupted by a server restart. Please try again.';
    save(s);
  }
}

const PORT = Number(process.env.PORT || 8080);
app.listen(PORT, () => console.log(`BAIT HQ listening on :${PORT} (chamber: ${chamberInfo().mode})`));
