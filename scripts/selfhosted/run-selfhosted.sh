#!/usr/bin/env bash
# One-command local run: Flagsmith (Docker) -> bootstrap flags/experiment -> build -> serve.
set -euo pipefail
cd "$(dirname "$0")/../.."
SECRETS=/home/box/secrets/flagsmith.env
[ -f "$SECRETS" ] || { echo "Missing $SECRETS (see README: Secrets)"; exit 1; }
(cd ../flagsmith && sudo docker compose --env-file "$SECRETS" up -d)
until curl -sf http://127.0.0.1:8010/health/liveness/ >/dev/null; do sleep 2; done
python3 scripts/selfhosted/bootstrap.py
node build.mjs
FS_TARGET=local exec node server.mjs
