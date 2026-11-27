#!/usr/bin/env bash
# Builds (or rebuilds) the BAIT HQ Sprite from this folder.
# Usage: deploy/setup-hq.sh <hq-sprite-name> <chamber-checkpoint>
#   e.g. deploy/setup-hq.sh bait-hq2 v20
# Afterwards the HQ Sprite still needs a Sprites token so it can drive the chamber.
# Run this yourself (keeps the token out of logs):
#   sprite exec -s <hq> --stdin -- /home/sprite/.local/bin/sprite auth setup --token "TOKEN" </dev/null
set -euo pipefail
HQ="${1:?hq sprite name}"
CP="${2:?chamber checkpoint, e.g. v20}"
S="${SPRITE_BIN:-$HOME/.local/bin/sprite}"
cd "$(dirname "$0")/.."

if ! "$S" list 2>/dev/null | grep -qx "$HQ"; then
  "$S" create "$HQ" --skip-console
fi
URL=$("$S" info -s "$HQ" | awk '/^URL:/{print $2}')
echo "HQ URL: $URL"

"$S" exec -s "$HQ" --stdin -- mkdir -p /home/sprite/bait /home/sprite/bait-data </dev/null
COPYFILE_DISABLE=1 tar --no-xattrs -czf - package.json package-lock.json src public \
  | "$S" exec -s "$HQ" --stdin -- tar xzf - -C /home/sprite/bait
"$S" exec -s "$HQ" --stdin --dir /home/sprite/bait -- bash -c '
  npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 && echo "deps ok"
  [ -x ~/.local/bin/sprite ] || curl -fsSL https://sprites.dev/install.sh | sh >/dev/null 2>&1
  ls ~/.local/bin/sprite >/dev/null && echo "sprite cli ok"' </dev/null

"$S" exec -s "$HQ" --stdin -- bash -c "
  sprite-env services delete bait >/dev/null 2>&1 || true
  sprite-env services create bait --cmd node --args src/server.js --dir /home/sprite/bait --http-port 8080 \
    --env 'CHAMBER_MODE=sprite,CHAMBER_SPRITE=bait-chamber,CHAMBER_CHECKPOINT=$CP,SPRITE_BIN=/home/sprite/.local/bin/sprite,PUBLIC_URL=$URL,BAIT_DATA=/home/sprite/bait-data' \
    --no-stream >/dev/null && echo 'service ok'" </dev/null
"$S" url update -s "$HQ" --auth public >/dev/null && echo "url public"
echo "Done. Next: give $HQ a Sprites token (see top of this file), then open $URL"
