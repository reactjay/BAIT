// The detonation chamber. Two modes:
//  CHAMBER_MODE=local  -> run detonate.js on this machine (dev only)
//  CHAMBER_MODE=sprite -> run detonate.js inside the disposable Sprite CHAMBER_SPRITE,
//                         then restore it to the clean checkpoint CHAMBER_CHECKPOINT.
// Scans are serialized: one chamber, one victim at a time.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const MODE = process.env.CHAMBER_MODE || 'local';
const SPRITE = process.env.CHAMBER_SPRITE || 'bait-chamber';
const CHECKPOINT = process.env.CHAMBER_CHECKPOINT || 'v1';
const SPRITE_BIN = process.env.SPRITE_BIN || 'sprite';
const REMOTE_DIR = process.env.CHAMBER_DIR || '/home/sprite/bait';

function run(cmd, args, { timeoutMs = 90000 } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { env: process.env });
    p.stdin.end(); // sprite exec --stdin reads nothing; never block on a prompt
    let stdout = '',
      stderr = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    p.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: String(e) });
    });
  });
}

function parse(stdout) {
  const line = stdout.split('\n').find((l) => l.startsWith('BAIT_RESULT:'));
  if (!line) return null;
  try {
    return JSON.parse(line.slice('BAIT_RESULT:'.length));
  } catch {
    return null;
  }
}

let queue = Promise.resolve();

export function chamberInfo() {
  return { mode: MODE, sprite: MODE === 'sprite' ? SPRITE : null, checkpoint: MODE === 'sprite' ? CHECKPOINT : null };
}

// Returns { result, rewind } where rewind is a Promise. The verdict can be shown right away;
// the queue still waits for the wipe, so every scan starts on a clean chamber.
export function detonate(url, onStage = () => {}) {
  const job = queue.then(() => doDetonate(url, onStage));
  queue = job
    .then(
      (r) => r.rewind,
      (e) => e.rewind
    )
    .catch(() => {});
  return job;
}

async function doDetonate(url, onStage) {
  if (MODE !== 'sprite') {
    onStage('detonating (local dev chamber)');
    const r = await run(process.execPath, [path.join(here, 'detonate.js'), url]);
    const result = parse(r.stdout);
    if (!result) throw new Error('detonation failed: ' + r.stderr.slice(-500));
    return { result, rewind: Promise.resolve({ mode: 'local', ms: 0, note: 'local mode: no rewind' }) };
  }

  onStage(`waking chamber "${SPRITE}"`);
  await ensureReady();
  onStage(`detonating inside Sprite "${SPRITE}"`);
  const execArgs = [
    'exec',
    '-s',
    SPRITE,
    '--stdin',
    '--no-port-forward',
    '--dir',
    REMOTE_DIR,
    '--',
    'node',
    'src/detonate.js',
    url,
  ];
  let r = await run(SPRITE_BIN, execArgs, { timeoutMs: 120000 });
  let result = parse(r.stdout);
  if (!result && /failed to connect|deadline exceeded|not running|502|503/i.test(r.stderr + r.stdout)) {
    onStage('chamber was still waking up, retrying');
    await ensureReady();
    r = await run(SPRITE_BIN, execArgs, { timeoutMs: 120000 });
    result = parse(r.stdout);
  }

  onStage(`rewinding "${SPRITE}" to clean checkpoint ${CHECKPOINT}`);
  const rewind = (async () => {
    const t0 = Date.now();
    const rr = await run(SPRITE_BIN, ['restore', '-s', SPRITE, CHECKPOINT], { timeoutMs: 180000 });
    return {
      mode: 'sprite',
      checkpoint: CHECKPOINT,
      ms: Date.now() - t0,
      ok: rr.code === 0,
      log: (rr.stdout + rr.stderr).slice(-300),
    };
  })();

  if (!result) throw Object.assign(new Error('detonation failed: ' + (r.stderr || r.stdout).slice(-500)), { rewind });
  return { result, rewind };
}

// Restores are async and a cold Sprite takes a moment to accept commands.
async function ensureReady() {
  for (let i = 0; i < 20; i++) {
    const ping = await run(SPRITE_BIN, ['exec', '-s', SPRITE, '--stdin', '--no-port-forward', '--', 'true'], {
      timeoutMs: 15000,
    });
    if (ping.code === 0) return true;
    await new Promise((res) => setTimeout(res, 1500));
  }
  return false;
}
