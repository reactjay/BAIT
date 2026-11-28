// BAIT detonation script. Runs INSIDE the disposable chamber (or locally in dev).
// Usage: node src/detonate.js <url>
// Prints one line: BAIT_RESULT:<json>
// Safety: web pages only. Downloads are refused. Honeytoken credentials are fake and
// any request carrying them is intercepted and ABORTED (never reaches the scammer).
import { chromium } from 'playwright';

const target = process.argv[2];
if (!target) {
  console.error('usage: node src/detonate.js <url>');
  process.exit(2);
}

const HONEY = {
  email: `bait.${Math.random().toString(36).slice(2, 8)}@honeytoken.invalid`,
  password: `BAIT-honey-${Math.random().toString(36).slice(2, 10)}`,
  card: '4000000000000002',
  phone: '+10000000000',
  seed: 'bait honey token fake words never real wallet seed phrase test only',
};
const honeyValues = Object.values(HONEY);
const enc = (v) => encodeURIComponent(v).replace(/%20/g, '+');

const out = {
  input_url: target,
  final_url: null,
  title: '',
  redirects: [],
  requests: [],
  domains: [],
  downloads_blocked: [],
  dialogs: [],
  forms: [],
  password_fields: 0,
  text_sample: '',
  exfil: [], // where the honeytoken tried to go
  screenshot_b64: null,
  after_submit_screenshot_b64: null,
  error: null,
  ms: 0,
};

const t0 = Date.now();
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const ctx = await browser.newContext({
    acceptDownloads: false,
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 800 },
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  });
  const page = await ctx.newPage();

  await page.route('**/*', async (route) => {
    const req = route.request();
    const body = req.postData() || '';
    const url = req.url();
    if (
      honeyValues.some(
        (v) =>
          body.includes(v) ||
          body.includes(enc(v)) ||
          body.includes(encodeURIComponent(v)) ||
          url.includes(encodeURIComponent(v)) ||
          url.includes(v)
      )
    ) {
      out.exfil.push({ url, method: req.method(), fields: body.slice(0, 500) });
      // the fake creds never leave the chamber
      if (!req.isNavigationRequest()) return route.abort();
      let h = url;
      try {
        h = new URL(url).hostname;
      } catch {}
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: `<html><head><meta charset="utf-8"></head><body style="margin:0;background:#140a0c;color:#fff;font-family:system-ui;display:grid;place-items:center;height:100vh;text-align:center">
<div><div style="font-size:72px">🪝</div><h1 style="font-size:34px;margin:8px 0">BAIT intercepted this</h1>
<p style="font-size:18px;color:#ffb3bb">This page just tried to send a password to<br><b style="color:#ff4d5e">${h.replace(/[<>&"]/g, '')}</b></p>
<p style="color:#9aa">They were fake honeytoken credentials, and the request was blocked inside the disposable Sprite.</p></div></body></html>`,
      });
    }
    return route.continue();
  });

  page.on('request', (r) => {
    if (out.requests.length < 200) out.requests.push({ url: r.url().slice(0, 300), method: r.method(), type: r.resourceType() });
  });
  page.on('response', (r) => {
    const s = r.status();
    if (s >= 300 && s < 400) out.redirects.push({ from: r.url().slice(0, 300), status: s, to: r.headers()['location'] || '' });
  });
  page.on('download', (d) => out.downloads_blocked.push(d.suggestedFilename()));
  page.on('dialog', async (d) => {
    out.dialogs.push(d.message().slice(0, 200));
    await d.dismiss().catch(() => {});
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    out.error = null;
    try {
      await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(1200); // let delayed tricks (auto-downloads, pop-ups) fire
    } catch (e) {
      out.error = String(e.message || e).split('\n')[0];
    }
    // A sleeping host can answer with a temporary 502 page; give it one more go.
    const body = await page.evaluate(() => document.body?.innerText?.slice(0, 200) || '').catch(() => '');
    if (!out.error && !/Error 50[23]|isn't answering/i.test(body)) break;
    out.redirects = [];
    out.requests = [];
    await page.waitForTimeout(3000);
  }

  out.final_url = page.url();
  out.title = await page.title().catch(() => '');
  out.forms = await page
    .evaluate(() =>
      [...document.forms].slice(0, 10).map((f) => ({
        action: f.action,
        method: (f.method || 'get').toLowerCase(),
        inputs: [...f.querySelectorAll('input,select,textarea')].slice(0, 30).map((i) => ({
          type: i.tagName === 'TEXTAREA' ? 'textarea' : i.type || i.tagName.toLowerCase(),
          name: i.name || i.id || '',
          placeholder: i.placeholder || '',
          autocomplete: i.autocomplete || '',
        })),
      }))
    )
    .catch(() => []);
  out.password_fields = await page
    .locator('input[type=password]')
    .count()
    .catch(() => 0);
  out.text_sample = await page.evaluate(() => (document.body?.innerText || '').slice(0, 3000)).catch(() => '');
  const shot = await page.screenshot({ type: 'jpeg', quality: 55 }).catch(() => null);
  if (shot) out.screenshot_b64 = shot.toString('base64');

  // Take the bait: fill any credential form with honeytokens and submit.
  if (
    out.password_fields > 0 ||
    out.forms.some((f) =>
      f.inputs.some((i) => /card|cvv|otp|pin|bvn|ssn|phrase|seed|mnemonic|recovery|private/i.test(i.name + ' ' + i.placeholder))
    )
  ) {
    await page
      .evaluate((H) => {
        for (const t of document.querySelectorAll('textarea')) {
          const k = `${t.name} ${t.id} ${t.placeholder}`.toLowerCase();
          t.value = /phrase|seed|mnemonic|recovery|private/.test(k) ? H.seed : H.email;
          t.dispatchEvent(new Event('input', { bubbles: true }));
        }
        for (const i of document.querySelectorAll('input')) {
          const k = `${i.type} ${i.name} ${i.id} ${i.placeholder} ${i.autocomplete}`.toLowerCase();
          if (i.type === 'hidden' || i.type === 'submit' || i.type === 'checkbox') continue;
          if (i.type === 'email' || /mail|user|login/.test(k)) i.value = H.email;
          else if (i.type === 'password' || /pass|pin|otp|cvv/.test(k)) i.value = H.password;
          else if (/card|pan|number|cc-/.test(k)) i.value = H.card;
          else if (/mm|exp/.test(k)) i.value = '12/30';
          else if (/phone|tel|mobile/.test(k)) i.value = H.phone;
          else i.value = H.email;
          i.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, HONEY)
      .catch(() => {});
    const submit = page.locator('form button, form input[type=submit], button[type=submit]').first();
    if (await submit.count().catch(() => 0)) {
      await submit.click({ timeout: 3000 }).catch(() => {});
    } else {
      await page.evaluate(() => document.forms[0]?.requestSubmit?.()).catch(() => {});
    }
    await page.waitForTimeout(2500);
    const shot2 = await page.screenshot({ type: 'jpeg', quality: 55 }).catch(() => null);
    if (shot2) out.after_submit_screenshot_b64 = shot2.toString('base64');
  }

  out.domains = [
    ...new Set(
      out.requests
        .map((r) => {
          try {
            return new URL(r.url).hostname;
          } catch {
            return null;
          }
        })
        .filter(Boolean)
    ),
  ];
} catch (e) {
  out.error = out.error || String(e.message || e).split('\n')[0];
} finally {
  await browser.close().catch(() => {});
  out.ms = Date.now() - t0;
  process.stdout.write('BAIT_RESULT:' + JSON.stringify(out) + '\n');
}
