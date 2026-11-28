#!/usr/bin/env bash
# One-command local run against Flagsmith Cloud: bootstrap (idempotent) -> build -> serve on 127.0.0.1:5180.
# Needs /home/box/secrets/flagsmith_cloud_admin.key (Organisation Admin API key, mode 600). Never printed.
# Self-hosted OSS variant: scripts/selfhosted/run-selfhosted.sh
set -euo pipefail
cd "$(dirname "$0")"
python3 scripts/bootstrap_cloud.py
node build.mjs
exec node server.mjs
