// Verdict = heuristic signals (always) + TypeSafeAI Jev decision (if connector works)
// + LLM plain-English explanation (if any LLM works).
import { gatewayBase } from './gateway.js';
import { chat } from './llm.js';

const SHORTENERS = /^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|ow\.ly|shorturl\.at|tiny\.cc|s\.id)$/i;
const URGENCY =
  /(verify|suspend|locked|urgent|immediately|within 24|confirm your|update your|won|winner|prize|claim|reward|refund|bvn|nin|otp|security alert|unusual activity|final notice|gift card)/gi;

// What did the page try to steal? Read our honeytokens back out of the intercepted request.
export function leaked(det) {
  const f = det.exfil.map((e) => decodeURIComponent((e.fields || '').replace(/\+/g, ' ')) + ' ' + e.url).join(' ');
  if (/bait honey token fake words/.test(f)) return 'recovery phrase';
  if (/4000000000000002/.test(f)) return 'card number';
  return 'password';
}

function host(u) {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return '';
  }
}
function registrable(h) {
  const p = h.split('.');
  return p.slice(-2).join('.');
}

export function heuristics(message, det) {
  const signals = [];
  const add = (weight, label) => signals.push({ weight, label });
  const inHost = host(det.input_url);
  const finalHost = host(det.final_url || det.input_url);

  if (SHORTENERS.test(inHost)) add(10, `The link hides its real address behind a shortener (${inHost})`);
  if (det.redirects.length >= 2) add(10, `It bounced through ${det.redirects.length} redirects before showing a page`);
  if (inHost && finalHost && registrable(inHost) !== registrable(finalHost))
    add(10, `The link said ${inHost} but you end up on ${finalHost}`);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(finalHost)) add(15, 'The page lives at a bare IP address, not a real domain');
  if (/xn--/.test(finalHost)) add(15, 'The domain uses look-alike characters');
  if ((finalHost.match(/-/g) || []).length >= 3) add(5, 'The domain is stuffed with hyphens, a common trick');
  if (/\.(zip|top|xyz|click|country|gq|tk|ml|cf|rest|cam|icu)$/.test(finalHost))
    add(8, 'It uses a cheap domain ending that scammers favour');
  if (det.password_fields > 0) add(20, `It asks for your password`);
  const sensitive = det.forms
    .flatMap((f) => f.inputs)
    .filter((i) => !/mail|user/i.test(i.name) && /cvv|otp|pin|bvn|ssn|nin|account/i.test(i.name + ' ' + i.placeholder));
  if (sensitive.length)
    add(
      20,
      `It asks for codes or numbers a bank would never ask for this way (${[...new Set(sensitive.map((i) => i.name || i.placeholder))].slice(0, 4).join(', ')})`
    );
  const offsite = det.forms.filter((f) => f.action && host(f.action) && registrable(host(f.action)) !== registrable(finalHost));
  if (offsite.length) add(15, `The form sends what you type to a different site: ${host(offsite[0].action)}`);
  const seedBox = det.forms
    .flatMap((f) => f.inputs)
    .some((i) => /phrase|seed|mnemonic|recovery|private/i.test(i.name + ' ' + i.placeholder));
  if (seedBox)
    add(35, 'It asks for a wallet recovery phrase. No real service ever needs this, and anyone who has it can empty the wallet');
  const cardBox = det.forms
    .flatMap((f) => f.inputs)
    .some((i) => /cardnumber|card_number|cc-number|cvv|cvc/i.test(i.name + ' ' + i.autocomplete + ' ' + i.placeholder));
  if (cardBox) add(15, 'It asks for your full card number and CVV');
  if (det.exfil.length)
    add(30, `It tried to send our fake ${leaked(det)} to ${[...new Set(det.exfil.map((e) => host(e.url)))].join(', ')}`);
  const sneaky = det.downloads_blocked.filter((n) => /\.(pdf|docx?|jpg|png|txt)\.(exe|scr|bat|cmd|js|vbs|apk|msi)$/i.test(n));
  if (sneaky.length) add(30, `The file is disguised: "${sneaky[0]}" looks like a document but is a program`);
  if (det.downloads_blocked.length)
    add(20, `It tried to download a file onto the device: ${det.downloads_blocked.join(', ')} (blocked)`);
  if (det.dialogs.length) add(5, 'It throws pop-up dialogs at you');
  const urg = [...new Set((((message || '') + ' ' + det.text_sample).match(URGENCY) || []).map((s) => s.toLowerCase()))];
  if (urg.length)
    add(
      Math.min(15, urg.length * 4),
      `It uses pressure words: ${urg
        .slice(0, 5)
        .map((w) => '"' + w + '"')
        .join(', ')}`
    );
  if (det.error && !det.final_url?.startsWith('http')) add(0, `The page did not load: ${det.error}`);

  const score = Math.min(
    100,
    signals.reduce((s, x) => s + x.weight, 0)
  );
  return { score, signals: signals.sort((a, b) => b.weight - a.weight) };
}

// TypeSafeAI "Jev" decision model via the Sprites connector (POST /v1/systemone).
// TODO(confirm body schema from the connector's "API Usage example" in the Fly dashboard).
async function jev(summary) {
  const base = await gatewayBase('typesafe');
  if (!base) return null;
  try {
    const body = process.env.JEV_BODY_TEMPLATE
      ? JSON.parse(process.env.JEV_BODY_TEMPLATE.replace('"{{QUESTION}}"', JSON.stringify(summary)))
      : { question: 'Is this web page a phishing or scam attempt?', type: 'yes_no', data: summary };
    const r = await fetch(base + '/v1/systemone', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) return { error: `HTTP ${r.status}`, raw: j };
    return { raw: j };
  } catch (e) {
    return { error: e.message };
  }
}

// Fast verdict from the rules, plus a promise for the AI-written summary (arrives later).
export function judge(message, det) {
  const h = heuristics(message, det);
  const summary = {
    link: det.input_url,
    landed_on: det.final_url,
    title: det.title,
    redirects: det.redirects.length,
    password_fields: det.password_fields,
    exfil_targets: det.exfil.map((e) => e.url),
    stolen: det.exfil.length ? leaked(det) : null,
    signals: h.signals.map((s) => s.label),
    page_text: det.text_sample.slice(0, 1200),
    message: (message || '').slice(0, 1200),
  };
  const label = h.score >= 50 ? 'SCAM' : h.score >= 25 ? 'SUSPICIOUS' : 'LOOKS SAFE';
  const verdict = {
    label,
    score: h.score,
    leaked: summary.stolen,
    signals: h.signals,
    explanation: fallbackExplain(label, h),
    explanation_provider: "BAIT's built-in rules",
  };
  const ai = (async () => {
    const [jevRes, explain] = await Promise.all([
      jev(summary),
      chat(
        'You are BAIT, a scam-detection agent. You opened a suspicious link inside an isolated, disposable computer. ' +
          'Tell a non-technical person, in 2 or 3 short plain sentences, whether this is a scam and what it was trying to do. ' +
          'Write like a calm friend who knows security, not like a report. No markdown, no headings, no em dashes. Finish with one thing they should do. ' +
          `Our rules rated it ${label}; agree unless the evidence clearly says otherwise.`,
        JSON.stringify(summary),
        { maxTokens: 1500 }
      ),
    ]);
    return { jev: jevRes, explanation: explain?.text || null, explanation_provider: explain?.provider || null };
  })();
  return { verdict, ai };
}

function fallbackExplain(label, h) {
  if (label === 'LOOKS SAFE')
    return 'Nothing here tried to grab your details or push a download. Still, when you need to log in somewhere, type the address yourself.';
  const caught = h.signals.find((s) => s.label.startsWith('It tried to send our fake'));
  if (caught) {
    const what = caught.label.match(/our fake (.+?) to /)[1];
    const where = caught.label.split(' to ').pop();
    return `This is a phishing page. When we typed in a fake ${what}, it tried to send it to ${where}. Don't enter anything, and delete the message.`;
  }
  const disguised = h.signals.find((s) => s.label.startsWith('The file is disguised'));
  if (disguised)
    return `This page tries to slip a program onto your device disguised as a document (${disguised.label.match(/"(.+?)"/)[1]}). Don't open anything it downloads, and delete the message.`;
  const lc = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const top = h.signals[0] ? lc(h.signals[0].label) : 'several warning signs';
  return label === 'SCAM'
    ? `This is very likely a scam: ${top}. Don't enter anything, and delete the message.`
    : `Be careful with this one: ${top}. If it claims to be your bank, call them using the number on your card.`;
}
