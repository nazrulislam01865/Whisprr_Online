#!/usr/bin/env bash
# Builds both clients, starts clean servers, runs every scenario, then shuts down.
# SIZE=20 makes the group test quick. KEEP=1 leaves the servers running.
set -euo pipefail
cd "$(dirname "$0")"
[ -n "${KEEP:-}" ] || trap 'docker compose -f ../shared/compose.yaml down -v >/dev/null 2>&1' EXIT
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/../shared/native/target}"
export NATIVE="$CARGO_TARGET_DIR/debug/native-client"
cargo build --quiet --locked --manifest-path ../shared/native/Cargo.toml
(cd web && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && node build.mjs)
CONSENT_MODE=auto ../shared/start.sh
node tests/run.ts
node tests/group.ts
