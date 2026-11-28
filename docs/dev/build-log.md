# BAIT build log

A running log written during Hacksgiving week (Nov 27–29, 2026) so work could be handed between sessions.

Append a dated entry after every meaningful step: what was done, commands run, results, blockers, next step.

## 2026-11-27 (Fri)
- Chose idea BAIT (see docs/dev/handoff.md). Created `~/Documents/bait-hackathon`, wrote docs/dev/handoff.md + docs/dev/build-log.md + CLAUDE.md.
- Machine: macOS, Homebrew, Node v26.5.0, Python 3.15.2. flyctl/sprite CLIs not installed yet.
- Installed Sprite CLI (`~/.local/bin/sprite`, v2026-11-03) after reviewing install.sh. `brew install flyctl` started (not strictly needed; Sprites use `sprite`).
- User already has a Fly.io account (dashboard shows $1 starter credit, no card). `sprite login` started — waiting for user to approve in browser. If it expired, rerun `~/.local/bin/sprite login` and give the user the printed link.
- Wrote the app (Node, ESM):
  - `src/detonate.js` — Playwright: load URL, log redirects/requests/domains, screenshot, detect forms, fill honeytoken creds, intercept+ABORT any request carrying them (records exfil target), 2nd screenshot. Prints `BAIT_RESULT:<json>`.
  - `src/chamber.js` — CHAMBER_MODE=local (dev) or sprite (exec in `bait-chamber`, then `sprite restore` to CHAMBER_CHECKPOINT, waits until ready, measures rewind ms). Serialized queue.
  - `src/verdict.js` — heuristic signals/score + TypeSafeAI Jev (body schema TODO) + LLM explanation.
  - `src/llm.js` — Anthropic via connector (SDK w/ baseURL=gateway) → Ollama Cloud via connector → local ANTHROPIC_API_KEY → null.
  - `src/gateway.js` — connector base URL from env `GATEWAY_<NAME>` or discovery `https://api.sprites.dev/v1/gateway/list`.
  - `src/memory.js` — local scam fingerprint memory (Pinecone mirror TODO). `src/uncle.js` — "Uncle Bartholomew" persona + canned fallback.
  - `src/lab.js` — our own fake demo pages: `/lab/r1`→`/lab/r2`→`/lab/phish` (fictional "Paylagoon Bank"), `/lab/safe`.
  - `src/server.js` + `public/index.html` — HQ web app/API on :8080.
- `npm install` done. `npx playwright install chromium` running.
- NEXT: local test (`CHAMBER_MODE=local npm start`, open http://localhost:8080, run both demos). Then after login: create sprites `bait-hq` + `bait-chamber` (see "Deploy plan" in docs/dev/handoff.md).
- LOCAL TEST PASSED (CHAMBER_MODE=local): phish demo `/lab/r1` → SCAM 100/100, 2 redirects, honeytoken exfil to `collect.paylagoon-secure-verify.example` caught; safe demo → LOOKS SAFE 0; Uncle reply works (canned, no LLM locally); memory recall works.
- Fixes: email fields no longer filled with card number; navigation exfil now fulfilled with a "🪝 BAIT intercepted this" page (nice 2nd screenshot) instead of a blank abort.
- Note: python's json needs strict=False to parse scan JSON (page text has control chars) — only matters for ad-hoc curl checks.
- STILL BLOCKED: `sprite login` waiting for user approval (link printed in the background task). NEXT: once logged in, follow "Deploy plan" in docs/dev/handoff.md.
- `sprite login` OK (2nd link; 1st expired). Org: `japlaze`. flyctl also installed via brew (unused).
- Created **bait-chamber** (Ubuntu 26.04, Node 24). NOTE: `sprite file push` fails with "directory does not exist" → copy code with a tar stream instead:
  `COPYFILE_DISABLE=1 tar --no-xattrs -czf - package.json package-lock.json src public | sprite exec -s <name> --stdin -- tar xzf - -C /home/sprite/bait`
  Also: `sprite exec` needs `--stdin` (with `</dev/null`) or it asks to confirm.
- Chamber: `npm ci` + `npx playwright install --with-deps chromium`; detonate example.com OK. Clean checkpoint = **v2**. Rewind test: wrote /home/sprite/INFECTED, `sprite restore -s bait-chamber v2` → file gone, ~7s incl. wait-ready.
- Created **bait-hq**: code copied, `npm ci --omit=dev`, sprite CLI installed at /home/sprite/.local/bin/sprite. Service `bait` created (http-port 8080, env CHAMBER_MODE=sprite, CHAMBER_SPRITE=bait-chamber, CHAMBER_CHECKPOINT=v2, SPRITE_BIN=/home/sprite/.local/bin/sprite, PUBLIC_URL, BAIT_DATA=/home/sprite/bait-data). URL made public.
- **LIVE: https://bait-hq-b6273.sprites.app** (chamber URL https://bait-chamber-b6273.sprites.app stays private).
- Gateway list format: `{"available":[{provider, display_name, ...}], ...}` — connected ones expected to carry gateway_base_url.
- BLOCKER: sprite CLI inside bait-hq has no auth → scans will fail at the chamber step. USER must create a token (Fly dashboard → Sprites → Tokens) and run on their Mac:
  `~/.local/bin/sprite exec -s bait-hq --stdin -- /home/sprite/.local/bin/sprite auth setup --token "PASTE_TOKEN" </dev/null`
  (Agent must not handle the token itself.) Then restart: `sprite exec -s bait-hq --stdin -- sprite-env services restart bait </dev/null`.
- To redeploy code to HQ: tar-stream src/public as above, then `sprite-env services restart bait`.
- User ran HQ token setup themselves. HQ sprite CLI now authed as org japlaze.
- BUG FIXED: chamber "ready" ping hung on `sprite exec` confirm prompt → all `sprite exec` calls now pass `--stdin` and close stdin. Added `ensureReady()` (wake chamber before each scan, retry once on "failed to connect"). Rewind time = `sprite restore` duration (~2.5s). Server marks cases left "running" by a restart as interrupted.
- BUG FIXED: chamber sometimes got a temporary 502 from HQ's public URL → detonate.js retries goto once on 502/"isn't answering". Intercept page now utf-8 (emoji was garbled).
- IMPORTANT: detonate.js lives in the chamber, and the chamber resets every scan. After changing detonate.js: tar-push src to bait-chamber, `sprite checkpoint create -s bait-chamber`, then recreate the HQ service with CHAMBER_CHECKPOINT=<new id>. **Current clean checkpoint: v14.**
- Recreate HQ service command (run via `sprite exec -s bait-hq --stdin -- bash -c '...' </dev/null`):
  `sprite-env services delete bait; sprite-env services create bait --cmd node --args src/server.js --dir /home/sprite/bait --http-port 8080 --env 'CHAMBER_MODE=sprite,CHAMBER_SPRITE=bait-chamber,CHAMBER_CHECKPOINT=v14,SPRITE_BIN=/home/sprite/.local/bin/sprite,PUBLIC_URL=https://bait-hq-b6273.sprites.app,BAIT_DATA=/home/sprite/bait-data'`
- LIVE TEST PASSED on Sprites: fake bank → SCAM 100, exfil caught, rewind 2.5–2.7s, whole case ~12s; safe → CLEAN 0; back-to-back scans OK. Deleted broken pre-fix test cases from /home/sprite/bait-data/scans.
- REDESIGN: public/index.html rewritten as a paper "case file" (IBM Plex Mono/Sans + Instrument Serif, rubber-stamp verdict, exhibits A/B, red flags, wipe notice, Uncle as letters). All copy rewritten in plain language; red-flag labels and fallback summaries in verdict.js rewritten.
- llm.js: Ollama model auto-picked via `/api/tags` (prefers gpt-oss:20b); override with OLLAMA_MODEL env.
- NEXT: user adds Ollama Cloud (free) and/or Anthropic connector in dashboard (policy: bait-hq only) → verify `/api/status` shows it → test Uncle + AI summary. Then: README, demo video, social post tagging @flydotio, Google Form.
- User added Ollama Cloud connector (id 0DDtAihHXs7KHqtgPjGrKg, policy name_prefix bait-hq, gateway https://api.sprites.dev/v1/gateway/ollama/0DDtAihHXs7KHqtgPjGrKg). Gateway works BUT every model returns "Add usage credits" (HTTP 402) → Ollama Cloud free plan has no API usage. Only `clef:27b` differs: "decision model, only supports /v1/systemone" (same shape as TypeSafeAI Jev; probably also needs credits).
- gateway.js: connector list now re-fetched every 60s (was cached forever, so new connectors never showed up).
- llm.js: added Gemini (`/v1beta/models/<m>:generateContent`, auto-picks a flash model) and OpenRouter (finds chat path, prefers `:free` models) via connectors. Order: Claude → Ollama → Gemini → OpenRouter → local key → canned. `aiHealth.last_ok` = provider that last answered; /api/status exposes `ai`; page shows it (no over-claiming).
- Deployed to HQ (no chamber change needed). NEXT: user adds a free **Google Gemini** connector (AI Studio key) with policy bait-hq → test summary + Uncle.
- Ollama rechecked: still HTTP 402 "Add usage credits" on all models → Ollama needs paid credits. Free path = Gemini connector (AI Studio key) or OpenRouter.
- 5 TEST MESSAGES (src/lab.js `testMessages()`, served at `/api/test-messages`, shown as "Try a test message" links): bank (/lab/r1 → password+OTP), parcel (/lab/s/7Hx → card+CVV), crypto (/lab/airdrop → recovery phrase textarea), job (/lab/job → auto-download "Offer_Letter.pdf.exe", harmless text), safe (/lab/safe). All fictional brands.
- detonate.js: fills textareas (seed phrase honeytoken), expiry, waits 1.2s for delayed tricks; detects honeytokens url-encoded with '+'. verdict.js: recovery-phrase signal, card+CVV signal, disguised double-extension download signal; `leaked()` says what was stolen (password / card number / recovery phrase); deduped pressure words; better fallback summaries.
- Chamber snapshot now **v20** (HQ service recreated with CHAMBER_CHECKPOINT=v20).
- Sprites restore got slow (13–52s) under load → verdict now returned BEFORE the wipe; wipe runs in background (queue still waits for it, so every scan starts clean). Page shows "Wiping the throwaway computer now…" then "Computer wiped … in Xs". `live` Map in server.js avoids save races.
- LIVE RESULTS (all on Sprites): bank SCAM 100 · parcel SCAM 80 (fake card number caught) · crypto SCAM 88 (fake recovery phrase caught) · job SCAM 50 (disguised .pdf.exe blocked) · safe CLEAN 0. Verdict in ~8–11s after the background-wipe change.
- Video work started: `video/` (GSAP installed as devDependency; real screenshots in video/assets/).
- UI: stamp no longer stretches on phones (`justify-self:start`).
- MOTION GRAPHIC: `video/index.html` (GSAP timeline, 21s, 1920×1080) + `video/render.mjs` (Playwright seeks each frame, ffmpeg → `video/out/bait-motion.mp4`, CRF 14, ~8MB, ~10 min render). `node video/render.mjs --stills 1.8,9.8` renders PNG stills for checking. Scenes: SMS arrives → "Don't tap it / Send it to BAIT" → chamber opens link + honey chips → SCAM stamp + evidence cards → rewind/wipe counter → Uncle letter → OPEN/INSPECT/BAIT/WIPE nodes → logo. Assets in video/assets (real screenshots from live scans + `video/capture-ui.mjs`). Note: use `immediateRender:false` on fromTo tweens or they break seeking.
- Wrote README.md and SUBMISSION.md (deadline math, Sat/Sun timeline, X post + replies, form answers).
- RISK: rules require ≥1 connector actually used; Ollama returns 402. Need Gemini (free) or credits before submitting.
- NEXT: Gemini connector → test → GitHub repo (ask user) → screen recording → X post → form.
- Gemini connector added by user (id JE-gieXE3zEZpJYajm6Smw, policy bait-hq). WORKS via gateway: summaries + Uncle (model auto-picked: gemini-flash-latest). **Connector requirement met.** (Note: AI Studio Gemini keys start with "AIza"; other Google key types are rejected.)
- Speed: AI summary is now async (`judge()` returns rules verdict + `ai` promise; server `trackAi()` swaps in the AI text; page shows "An AI-written summary is on the way" and keeps polling while `ai_pending`). Gemini tried before Ollama, thinking off (retries without thinkingConfig on 400).
- Live timing now: verdict 8s, wipe done 11s, Gemini summary ~54s.
- Final video rendered: video/out/bait-motion.mp4 (21s, 1080p, 8MB), sent to user.
- NEXT: GitHub repo (needs user OK) → screen recording → X post (Sat 15:00–17:00 WAT) → Google Form by Sun 20:00 WAT. See SUBMISSION.md.
- Pushed everything to https://github.com/reactjay/BAIT-HACKATHON (branch main, commit c5cad10). Repo is PRIVATE → user must make it public before posting/submitting. Secret scan before push found nothing. .gitignore excludes node_modules, data, render frames/stills.
- INCIDENT (2026-11-27 ~21:40 WAT): bait-hq URL returned "Storage not ready" / 502. `sprite exec` worked but the Sprite booted with an EMPTY filesystem (no /home/sprite/bait, no services) and `sprite checkpoint list -s bait-hq` timed out → Sprites-side storage problem. bait-chamber unaffected (files + checkpoints fine). Did NOT destroy bait-hq (may recover).
- Rebuilt HQ as **bait-hq2** with new script `deploy/setup-hq.sh <name> <checkpoint>` (create sprite, tar-push code, npm ci, install sprite CLI, create service, make URL public). **New live URL: https://bait-hq2-b6273.sprites.app.** Connector policies (name_prefix bait-hq) cover bait-hq2, Gemini visible. Docs/README/SUBMISSION updated to the new URL.
- bait-hq2 needs a Sprites token (user runs `sprite exec -s bait-hq2 --stdin -- /home/sprite/.local/bin/sprite auth setup --token "TOKEN" </dev/null`). Old scan history was lost with bait-hq.
- Old bait-hq came back (Fly recovered its storage) while bait-hq2 was live → two HQs sharing one chamber made scans wait on each other. Decision: **bait-hq2 is the only real HQ.** Old bait-hq now runs a tiny `redirect` service (/home/sprite/redirect.js) that 301s to https://bait-hq2-b6273.sprites.app.
- User set up the Sprites token on bait-hq2.
- 5 test messages on bait-hq2: bank SCAM 100 · parcel SCAM 80 · crypto SCAM 88 · job SCAM 50 · safe CLEAN 0. First two ~1 min (chamber busy with old HQ's queue), then 7–13s each.

## 2026-11-28 (Sat)
- Repo cleanup for judges: docs moved to `docs/` (`docs/dev/handoff.md`, `docs/dev/build-log.md`, `docs/sprites-notes.md`); `SUBMISSION.md` kept local-only (gitignored); README rewritten with demo GIF, app screenshot, architecture, Sprites-feature table, test table; MIT LICENSE; Prettier config + formatted code; `src/extract.js` split out of server.js.
- Tests: `npm test` (8 unit tests, node:test) and `npm run smoke` (starts BAIT in local mode, runs the five lab messages, all pass). Scripts: dev, format, deploy:hq, video:render, video:stills.
- Deployed tidied src/public to bait-hq2; live bank scan SCAM 100 (61s, chamber was asleep overnight). Chamber not re-snapshotted (detonate.js change was formatting only).
- Thread cards: `social/cards.html` (6 cards, 1200×675) rendered at 2× by `node social/render.mjs` → `social/out/card-1..6.png`; user's avatar in each footer (`social/assets/avatar.jpg`). Thread text in `social/thread.md` (local only). Competitor check: "Uncle Vern" (scam-email persona, 5 sponsor connectors) overlaps Uncle mode → lead posts with detonation/honeytokens/wipe; Uncle is optional last post.
