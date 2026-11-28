// Renders each card in social/cards.html to social/out/card-N.png (1200x675 at 2x).
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(new URL(import.meta.url).pathname);
fs.mkdirSync(path.join(here, 'out'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2 });
await page.goto('file://' + path.join(here, 'cards.html'));
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => (i.complete ? 1 : new Promise((r) => (i.onload = i.onerror = r))))]));
await page.waitForTimeout(400);
for (const el of await page.$$('section.card')) {
  const id = await el.getAttribute('id');
  await el.screenshot({ path: path.join(here, 'out', `${id}.png`) });
  console.log('wrote', id);
}
await browser.close();
