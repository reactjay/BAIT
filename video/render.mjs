// Renders video/index.html frame by frame (deterministic GSAP seek) and encodes an MP4.
// Usage: node video/render.mjs            -> video/out/bait-motion.mp4
//        node video/render.mjs --stills 1.5,4.6,8   -> PNG stills for checking
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const FPS = 30;
const args = process.argv.slice(2);
const stills = args[0] === '--stills' ? args[1].split(',').map(Number) : null;
const outDir = path.join(here, 'out');
const framesDir = path.join(outDir, 'frames');
fs.mkdirSync(framesDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto('file://' + path.join(here, 'index.html'));
await page.evaluate(() => window.ready);
await page.waitForTimeout(500);

if (stills) {
  for (const t of stills) {
    await page.evaluate((t) => window.seek(t), t);
    await page.screenshot({ path: path.join(outDir, `still-${t}.png`) });
  }
  console.log('stills written');
} else {
  for (const f of fs.readdirSync(framesDir)) fs.unlinkSync(path.join(framesDir, f));
  const duration = await page.evaluate(() => window.DURATION);
  const total = Math.round(duration * FPS);
  for (let i = 0; i < total; i++) {
    await page.evaluate((t) => window.seek(t), i / FPS);
    await page.screenshot({ path: path.join(framesDir, String(i).padStart(5, '0') + '.png') });
    if (i % 60 === 0) console.log(`frame ${i}/${total}`);
  }
  const out = path.join(outDir, 'bait-motion.mp4');
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-framerate',
    String(FPS),
    '-i',
    path.join(framesDir, '%05d.png'),
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '14',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    out,
  ]);
  console.log('wrote', out);
}
await browser.close();
