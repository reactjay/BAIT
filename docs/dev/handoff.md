# BAIT — Fly.io Hacksgiving 2026 entry (handoff doc)

> **Any agent picking this up: read this file, then `docs/dev/build-log.md` (newest entries at the bottom), then continue from "Next steps".**
> Update `docs/dev/build-log.md` after every meaningful step. Keep this file's "Status" and "Next steps" current.

## The hackathon
- **Event:** Fly.io Hacksgiving 2026 — https://fly.io/hacksgiving/
- **Deadline:** Sunday **Nov 29, 2026, before midnight PST** (≈ 09:00 Mon Nov 30 WAT). Winners announced Dec 1 by email.
- **Rules:** 1 entry per person, worldwide. Must be **built during Nov 23–29**. Must be **an agent that runs on Fly.io Sprites using at least one connector**. Must follow Fly.io ToS.
- **Prizes:** $2,500 grand, $1,500 second, $1,000 "Weird Uncle Award" (strangest agent).
- **Judges' companies:** Fly.io, TypeSafe AI, Box, Pinecone, Ollama, Apify → use their connectors.
- **To submit:**
  1. Sign up: https://fly.io/app/sign-up?s=hacksgiving
  2. Build the agent on Sprites w/ ≥1 connector.
  3. Post a short demo on X / Bluesky / LinkedIn / Reddit tagging **@flydotio**.
  4. Google Form (link on the hacksgiving page): code link + demo link + 1–2 sentence description.

## The idea — "BAIT: the agent that clicks the link so you don't"
User forwards a suspicious message (email/SMS text with a link). BAIT:
1. **Detonates** the link inside a disposable, hardware-isolated Sprite: headless browser (Playwright) loads it, follows redirects, screenshots, logs network requests, detects credential-harvest forms.
2. **Verdict:** TypeSafeAI "Jev" decision model → scam/safe + confidence. Pinecone stores scam fingerprints ("looks like N others").
3. **Rewinds:** restores a clean Sprite checkpoint (~1s). Credentials never touch the box (connectors hold them).
4. **Weird Uncle mode:** if scam, an LLM persona ("Uncle", via Ollama Cloud) replies to the scammer by email (AgentMail) to waste their time; user gets a recap.

### Safety boundaries (do not cross)
- Only open **web pages** in a headless browser. **Never download/execute binaries or malware** (Fly ToS).
- Demo with **our own fake phishing page** (we host it) — not live criminal infrastructure.
- Uncle replies by **email only**, never phone calls, never real personal data.

## Sprites facts (from fly.io/sprites, Nov 27 2026)
- Hardware-isolated Linux VMs for agents; persistent disk; sleep when idle; each has its own HTTPS URL (bind port **8080**); a request wakes it.
- Checkpoints: whole filesystem, ~1s, copy-on-write, live; restore to any checkpoint. Managed in-Sprite via `sprite-env` CLI or management API.
- API: `https://api.sprites.dev/v1/sprites/` (bearer token). CLI install: `sprites.dev/install.sh`. SDKs: JS `@fly/sprites`, Python `sprites-py`, Go, Elixir.
- Connectors: enable in Fly dashboard → Sprites → Connectors → Add connector; set access policy (allow our sprite by name). From inside the Sprite, call the gateway per the connector's "API Usage example"; credential never enters the Sprite. Docs: https://docs.fly.io/sprites/concepts/connectors
- Relevant connectors: **TypeSafeAI** (Jev decisions), **Pinecone**, **Ollama Cloud**, **Apify**, **Box**, **AgentMail** (email in/out), Anthropic/OpenAI, Steel Browser.
- Pricing: Free plan $5/mo usage; signup $1 trial no card.

## Architecture (planned)
```
user email/web form ──► BAIT server (Sprite, port 8080, Node)
                          ├─ detonate(url): Playwright in Sprite → screenshots, redirects, requests, forms
                          ├─ verdict: TypeSafeAI Jev (connector) [+ heuristic fallback]
                          ├─ memory: Pinecone (connector) [fallback: local JSON]
                          ├─ rewind: sprite-env checkpoint restore
                          ├─ uncle: Ollama Cloud LLM (connector) → AgentMail reply
                          └─ dashboard: results page with screenshots + verdict + uncle transcript
```
Every connector call has a **local fallback** so the demo works even if a connector is not approved.

## Status
- [x] Project folder created: `~/Documents/bait-hackathon`
- [x] Fly account exists (org japlaze); flyctl installed
- [x] Sprite CLI installed (~/.local/bin/sprite)
- [x] sprite login approved
- [x] sprites created: bait-chamber (clean checkpoint v2), bait-hq (service `bait`)
- [x] HQ sprite CLI token set up (user did it)
- [x] Code scaffold (tested locally, all demos pass)
- [x] Connectors: Gemini (working), Ollama (402, no credits); policy bait-hq only
- [x] Frontend redesign + copy rewrite
- [x] Deployed: https://bait-hq2-b6273.sprites.app (bait-hq storage broke on Fly side 2026-11-27 ~21:40 WAT; rebuilt as bait-hq2) (live scans working; chamber checkpoint v14)
- [x] 5 test messages (lab) verified live
- [x] Motion graphic video/out/bait-motion.mp4
- [x] README.md + SUBMISSION.md
- [x] WORKING connector: Gemini via Sprites gateway (summaries + Uncle)
- [ ] GitHub repo, screen recording, X post, Google Form

## Next steps
See bottom of `docs/dev/build-log.md`.

## Deploy plan (two Sprites)
1. `sprite create bait-chamber --skip-console`; push code: `sprite file push -s bait-chamber -r ./ /home/sprite/bait/` (exclude node_modules/data — push src/, package.json, package-lock.json); `sprite exec -s bait-chamber --dir /home/sprite/bait -- npm ci` ; `... -- npx playwright install --with-deps chromium`; test `... -- node src/detonate.js https://example.com`.
2. `sprite checkpoint create -s bait-chamber --comment "clean chamber"` → note id (e.g. v1) → CHAMBER_CHECKPOINT.
3. `sprite create bait-hq --skip-console`; push same code; `npm ci`; install sprite CLI inside hq and auth with a Sprites token (dashboard → Sprites → Tokens): `sprite auth setup --token "<org/..>"`.
4. In hq: `sprite-env services create bait --cmd node --args "src/server.js" --dir /home/sprite/bait --http-port 8080 --env "CHAMBER_MODE=sprite,CHAMBER_SPRITE=bait-chamber,CHAMBER_CHECKPOINT=v1,SPRITE_BIN=/home/sprite/.local/bin/sprite,PUBLIC_URL=<hq url>"`.
5. `sprite url update -s bait-hq --auth public`. Chamber stays private.
6. Connectors (dashboard → Sprites → Connectors): Anthropic and/or Ollama Cloud, TypeSafeAI, Pinecone; access policy: allow sprites with prefix `bait-hq`. Chamber gets NO connectors (that's the point).
