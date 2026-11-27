# Sprites cheat sheet (from docs.fly.io/sprites, read 2026-11-27)

## CLI
- Install: `curl -fsSL https://sprites.dev/install.sh | sh` → `~/.local/bin/sprite` (installed on this Mac).
- Login: `sprite login` (own browser OAuth vs Fly account; NOT flyctl's token). CI: `sprite auth setup --token "org-slug/org-id/token-id/token-value"` (tokens: dashboard → Sprites → Tokens).
- `sprite create <name> --skip-console`, `sprite use <name>` (writes .sprite), `sprite list`, `sprite info`, `sprite destroy -s <name>`.
- `sprite console` (Ctrl+\ to detach).
- `sprite exec -s <name> --dir /x --env K=v -- <cmd...>` (the `--` matters; auto port-forwards unless `--no-port-forward`).
- `sprite file push -s <name> -r ./dir/ /remote/dir/` · `sprite file pull -s <name> /remote/file .`
- URL: `https://<name>-<orgid>.sprites.app`, routes to port 8080. Public: `sprite url update --auth public` (default needs Bearer token).

## Services (survive sleep / cold boot) — run INSIDE the sprite
- `sprite-env services create web --cmd node --args "server.js" --dir /home/sprite/bait --http-port 8080 --env "K=v"`
- `--cmd` binary only; args comma-separated in `--args`. Only one service may own the HTTP port.
- list/get/restart/stop/start/delete. Logs: `/.sprite/logs/services/<name>.log`.

## Checkpoints
- Host: `sprite checkpoint create -s <name> --comment "clean"` → `v1`; `sprite checkpoint list`; `sprite restore -s <name> v1`.
- Inside: `sprite-env checkpoints create|list|restore vN`.
- Restore = destructive, async, restarts env, kills sessions. Snapshots filesystem only (not processes). → That's why BAIT uses TWO sprites: `bait-hq` (server, never restored) and `bait-chamber` (detonation box, restored after every scan).

## Connectors (call from INSIDE a sprite only)
- `https://api.sprites.dev/v1/gateway/<provider>/<connection_id>/<path>` — NO auth header; gateway identifies the sprite by request signature. `conn_...` ids.
- Discovery: `curl -s https://api.sprites.dev/v1/gateway/list` (gives gateway_base_url + usage_snippet per provider).
- Deny-by-default: set an access policy allowing our sprite (name prefix `bait-`).
- Errors: 403 policy/endpoint not allowed; 401 = call not from inside a sprite.
- TypeSafeAI: only `POST /v1/systemone`, `GET /v1/models`. Exact body schema: copy from the connector's dashboard "API Usage example" (TODO).
- Anthropic: Messages API only. Ollama Cloud: cloud models (key from ollama.com/settings/keys). Pinecone: `/indexes/<idx>/query`, `/vectors/upsert`.

## Image
Ubuntu 25.10, 100GB disk, Node/Python/Go/Bun preinstalled, sudo apt works. Playwright not documented → install with `npx playwright install --with-deps chromium`.
