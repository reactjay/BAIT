import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heuristics, leaked } from '../src/verdict.js';

// A minimal detonation result, as src/detonate.js would report it.
const base = (over = {}) => ({
  input_url: 'https://example.test/',
  final_url: 'https://example.test/',
  title: '',
  redirects: [],
  forms: [],
  password_fields: 0,
  exfil: [],
  downloads_blocked: [],
  dialogs: [],
  text_sample: '',
  domains: [],
  ...over,
});

test('a plain page has no red flags', () => {
  const h = heuristics('newsletter', base({ text_sample: 'The kale is thriving.' }));
  assert.equal(h.score, 0);
  assert.deepEqual(h.signals, []);
});

test('bank phish with caught honeytokens scores as a scam', () => {
  const det = base({
    input_url: 'https://short.test/r1',
    final_url: 'https://short.test/lab/phish',
    redirects: [{}, {}],
    password_fields: 1,
    forms: [
      {
        action: 'https://collect.evil.example/harvest',
        inputs: [
          { name: 'password', placeholder: '' },
          { name: 'otp', placeholder: '' },
        ],
      },
    ],
    exfil: [{ url: 'https://collect.evil.example/harvest', fields: 'password=BAIT-honey-abc' }],
    text_sample: 'URGENT: your account will be suspended within 24 hours. Verify immediately.',
  });
  const h = heuristics('', det);
  assert.ok(h.score >= 50, `expected a scam score, got ${h.score}`);
  assert.match(h.signals[0].label, /fake password to collect\.evil\.example/);
});

test('leaked() names what the page tried to steal', () => {
  assert.equal(leaked(base({ exfil: [{ url: 'x', fields: 'cardnumber=4000000000000002' }] })), 'card number');
  assert.equal(leaked(base({ exfil: [{ url: 'x', fields: 'phrase=bait+honey+token+fake+words+never' }] })), 'recovery phrase');
  assert.equal(leaked(base({ exfil: [{ url: 'x', fields: 'pw=BAIT-honey-1' }] })), 'password');
});

test('a disguised .pdf.exe download is flagged', () => {
  const h = heuristics('', base({ downloads_blocked: ['Offer_Letter.pdf.exe'] }));
  assert.ok(h.signals.some((s) => /disguised/.test(s.label)));
});

test('pressure words are listed once each', () => {
  const h = heuristics('Claim now! claim your prize', base({ text_sample: 'CLAIM before it expires' }));
  const words = h.signals.find((s) => /pressure words/.test(s.label)).label;
  assert.equal((words.match(/"claim"/g) || []).length, 1);
});
