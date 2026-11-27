# BAIT — the agent that clicks the link so you don't

Got a text or email with a link you don't trust? Paste it into BAIT. It opens the link on a **throwaway Fly.io Sprite**, records what the page does, types in **fake login details** to see where they get sent, then **wipes the Sprite back to a clean snapshot**. If it's a scam, Uncle Bartholomew (a chatty retired beekeeper) can write back to the scammer and waste their time.

**Live:** https://bait-hq2-b6273.sprites.app · Built for Fly.io Hacksgiving 2026.

## How it works

```
 you ──paste message──▶  bait-hq  (Sprite, public URL, service on :8080)
                           │  1. sprite exec ──▶ bait-chamber (Sprite, private, NO keys, NO connectors)
                           │        headless Chromium opens the link, follows redirects,
                           │        screenshots it, fills any form with honeytokens and
                           │        intercepts the request that carries them
                           │  2. verdict: red-flag rules + AI summary via Sprites connector
                           │  3. sprite restore bait-chamber <clean checkpoint>   (~3s)
                           └─ 4. Uncle mode: AI persona replies to the scammer
```

* **Two Sprites.** `bait-chamber` is the only machine that ever touches the suspicious page. It holds no API keys and has no connectors, and it's restored to a clean checkpoint after every case. `bait-hq` runs the web app and is never exposed to the page.
* **Honeytokens.** BAIT fills password, OTP, card and recovery-phrase boxes with fake values, then watches the network. Any request carrying them is caught and blocked inside the chamber, so we learn exactly where a phishing kit sends stolen data (`collect.paylagoon-secure-verify.example`) without sending anything real.
* **Checkpoints.** Sprites snapshot the whole filesystem. After each scan, `sprite restore` rewinds the chamber, so whatever the page did is gone. The verdict is shown first and the wipe finishes in the background; the next scan always waits for a clean chamber.
* **Connectors.** AI calls go through the Sprites API gateway (`https://api.sprites.dev/v1/gateway/<provider>/<id>/…`), so provider keys never live on a Sprite. BAIT supports Claude, Gemini, OpenRouter and Ollama Cloud connectors and falls back to built-in rules if none answer.

## Try it

The page has five test messages, all pointing at fake pages we host ourselves (every brand is made up):

| Test | What the page does | Expected |
|---|---|---|
| Bank alert | 2 redirects, asks for password + OTP, posts to another site | SCAM, fake password caught |
| Parcel fee | asks for card number + CVV | SCAM, fake card number caught |
| Crypto airdrop | asks for a 12-word recovery phrase | SCAM, fake phrase caught |
| Job offer | auto-downloads `Offer_Letter.pdf.exe` | SCAM, disguised download blocked |
| Normal link | a garden club newsletter | CLEAN |

## Safety

* Only web pages are opened, in a headless browser. Downloads are refused and never run.
* Fake details only. Intercepted requests are aborted, so nothing reaches the scammer.
* Uncle replies by text only, never shares real details, never sends money.

## Run it yourself

```bash
npm install
npx playwright install chromium
CHAMBER_MODE=local npm start        # http://localhost:8080, opens links locally (dev only)
```

On Sprites: see `HANDOFF.md` → "Deploy plan" (two Sprites, clean checkpoint, `sprite-env services`).

## Files

* `src/detonate.js` — runs in the chamber: Playwright, honeytokens, interception, screenshots
* `src/chamber.js` — `sprite exec` into the chamber, `sprite restore` afterwards
* `src/verdict.js` — red flags, what was stolen, plain-English summary
* `src/llm.js`, `src/gateway.js` — AI through Sprites connectors
* `src/uncle.js` — Uncle Bartholomew
* `src/lab.js` — our own fake scam pages for testing
* `public/index.html` — the case-file UI
* `video/` — the motion graphic (GSAP, rendered frame by frame with Playwright + ffmpeg)
