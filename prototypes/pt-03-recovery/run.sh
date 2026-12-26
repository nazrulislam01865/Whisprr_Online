#!/usr/bin/env bash
# Builds both clients, starts clean servers, runs every scenario, then shuts down.
# COUNT=1000 makes the history test quick. KEEP=1 leaves the servers running.
set -euo pipefail
cd "$(dirname "$0")"
[ -n "${KEEP:-}" ] || trap 'docker compose -f ../shared/compose.yaml down -v >/dev/null 2>&1' EXIT
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/../shared/native/target}"
export NATIVE="$CARGO_TARGET_DIR/debug/native-client"
export WEB="$PWD/../pt-02-qr-linking/web/dist" # the linked browser is PT-02's page
cargo build --quiet --locked --manifest-path ../shared/native/Cargo.toml
(cd ../pt-02-qr-linking/web && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && node build.mjs)
STANDBY=1 FAST_SEND=1 CONSENT_MODE=auto ../shared/start.sh
node tests/run.ts
node tests/history.ts
node tests/standby.ts
