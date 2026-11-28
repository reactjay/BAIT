// End-to-end check: starts BAIT in local mode and runs the five lab test messages.
// Needs Chromium: npx playwright install chromium
import { spawn } from 'node:child_process';

const PORT = 18080 + Math.floor(Math.random() * 1000);
const B = `http://localhost:${PORT}`;
const expected = { bank: 'SCAM', parcel: 'SCAM', crypto: 'SCAM', job: 'SCAM', safe: 'LOOKS SAFE' };
const server = spawn(process.execPath, ['src/server.js'], {
  env: { ...process.env, PORT: String(PORT), CHAMBER_MODE: 'local', BAIT_DATA: `/tmp/bait-smoke-${PORT}` },
  stdio: 'ignore',
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
try {
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(B + '/api/status');
      break;
    } catch {
      await sleep(200);
    }
  }
  for (const m of await (await fetch(B + '/api/test-messages')).json()) {
    const { id } = await (
      await fetch(B + '/api/scan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: m.text }),
      })
    ).json();
    let s;
    for (let i = 0; i < 90; i++) {
      s = await (await fetch(`${B}/api/scans/${id}`)).json();
      if (s.status !== 'running') break;
      await sleep(1000);
    }
    const ok = s.verdict?.label === expected[m.id];
    if (!ok) failed++;
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${m.label.padEnd(15)} ${s.verdict?.label ?? s.error} ${s.verdict ? s.verdict.score + '/100' : ''}`
    );
  }
} finally {
  server.kill();
}
process.exit(failed ? 1 : 0);
