// Captures crisp screenshots of the live BAIT UI for the motion graphic.
import { chromium } from 'playwright';
const B = 'https://bait-hq2-b6273.sprites.app';
const out = new URL('./assets/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await page.goto(B, { waitUntil: 'networkidle' });
const list = await (await fetch(B + '/api/scans')).json();
const bank = list.find((s) => s.label === 'SCAM' && /Paylagoon/.test(s.title || ''));
await page.evaluate((id) => open(id), bank.id);
await page.waitForTimeout(2500);
await page.screenshot({ path: out + 'ui-case.png' });
await page.evaluate(() => document.querySelector('.file h2')?.scrollIntoView());
await page.waitForTimeout(800);
await page.screenshot({ path: out + 'ui-exhibits.png' });
// phone-sized view of the case file
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => window.scrollTo(0, 0));
await page.evaluate(() => document.querySelector('.file')?.scrollIntoView());
await page.waitForTimeout(800);
await page.screenshot({ path: out + 'ui-phone.png' });
await browser.close();
console.log('ok');
