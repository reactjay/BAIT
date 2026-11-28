<div align="center">

# BAIT

**The agent that clicks the link so you don't.**

Paste a text or email with a link you don't trust. BAIT opens it on a throwaway Fly.io Sprite, types fake login details into the page to see where they go, then wipes the Sprite clean.

[**Try it live**](https://bait-hq2-b6273.sprites.app) · [Watch the 21s video](video/out/bait-motion.mp4) · Built for [Fly.io Hacksgiving 2026](https://fly.io/hacksgiving/)

<img src="docs/media/demo.gif" alt="BAIT opens a phishing link in a disposable Sprite, catches the fake password, stamps it SCAM and wipes the machine" width="760">

</div>

## What it does

1. **Opens the link somewhere safe.** A headless browser loads the page on `bait-chamber`, a Sprite with no API keys, no accounts and no connectors.
2. **Takes the bait on purpose.** Any password, OTP, card or recovery-phrase box gets filled with fake *honeytoken* values. When the page sends them, BAIT catches the request, records where it was going, and blocks it. You learn exactly where a phishing kit sends stolen data, and nothing real ever leaves.
3. **Gives a plain verdict.** Red-flag rules score the evidence (redirect chains, off-site forms, pressure words, disguised downloads), and Gemini writes a two-sentence explanation through a Sprites connector.
4. **Wipes the machine.** `sprite restore` rolls the chamber back to a clean checkpoint, usually in about 3 seconds. Whatever the page did is gone before the next link arrives.
5. **Wastes the scammer's time.** If it's a scam, Uncle Bartholomew, a retired beekeeper who is always *about* to pay, writes back.

<img src="docs/media/app.png" alt="BAIT case file: SCAM stamp, plain-English summary, wipe notice and exhibits" width="100%">

## Architecture

```
                     ┌──────────────────────── Fly.io Sprites ───────────────────────┐
  you ── message ──▶ │  bait-hq2  (public URL, Node service on :8080)                 │
                     │    │                                                           │
                     │    ├─ sprite exec ──▶ bait-chamber  (private · no keys)        │
                     │    │                    Chromium + honeytokens + interception  │
                     │    ├─ verdict: rules now, AI summary when it lands             │
                     │    ├─ sprite restore bait-chamber <clean checkpoint>  (~3s)    │
                     │    └─ Sprites gateway ──▶ Gemini   (key never on a Sprite)     │
                     └────────────────────────────────────────────────────────────────┘
```

| Sprites feature | How BAIT uses it |
|---|---|
| Hardware-isolated VMs | The suspicious page only ever runs on `bait-chamber`, never on the machine serving the app. |
| Checkpoints | A clean snapshot of the chamber is restored after every case. |
| Connectors | AI calls go through `api.sprites.dev/v1/gateway/...`; the Gemini key stays in Fly's vault. The chamber has no connector access at all. |
| Services + public URL | `bait-hq2` runs the app as a `sprite-env` service that survives sleep and wakes on request. |

## Try it

The live site has five built-in test messages. They point at fake pages BAIT hosts itself, and every brand in them is made up.

| Test message | What the page does | Result |
|---|---|---|
| Bank alert | 2 redirects, asks for password + OTP, posts to another site | **SCAM 100**, fake password caught |
| Parcel fee | asks for card number + CVV | **SCAM 80**, fake card number caught |
| Crypto airdrop | asks for a 12-word recovery phrase | **SCAM 88**, fake phrase caught |
| Job offer | auto-downloads `Offer_Letter.pdf.exe` | **SCAM 50**, disguised download blocked |
| Normal link | a garden club newsletter | **CLEAN** |

## Run it locally

```bash
npm install
npm run setup:browser   # headless Chromium for Playwright
npm run dev             # http://localhost:8080 (local mode: links open on this machine, no wipe)
npm test                # unit tests
npm run smoke           # end-to-end: runs all five test messages
```

Deploying to Sprites takes two of them: a chamber with a clean checkpoint, and an HQ. `npm run deploy:hq -- <hq-name> <checkpoint>` builds the HQ; the full steps are in [`docs/dev/handoff.md`](docs/dev/handoff.md#deploy-plan-two-sprites).

## Safety

- Only web pages are opened. Downloads are refused and never run.
- Only fake details are typed. Requests carrying them are aborted inside the chamber.
- Uncle replies with text only. He never shares real details and never sends money.
- The test pages and brands are fictional and hosted by BAIT itself.

## Project layout

```
src/
  server.js     HTTP API + case store
  chamber.js    sprite exec into the chamber, sprite restore afterwards
  detonate.js   runs inside the chamber: Playwright, honeytokens, interception, screenshots
  verdict.js    red flags, what was stolen, plain-English summary
  llm.js        AI through Sprites connectors (Gemini, Claude, Ollama, OpenRouter)
  gateway.js    finds connector gateway URLs
  uncle.js      Uncle Bartholomew
  memory.js     "seen this scam before" fingerprints
  lab.js        the fake scam pages used for testing
  extract.js    pulls the link out of a message
public/         the case-file UI
test/           unit tests (node:test)
scripts/        smoke test
deploy/         setup-hq.sh
video/          the motion graphic: GSAP scene, rendered frame by frame with Playwright + ffmpeg
docs/           Sprites notes, build log, handoff notes
```

## License

MIT
