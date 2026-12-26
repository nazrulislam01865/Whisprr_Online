#!/usr/bin/env bash
# Clean start, all scenarios, then shut down. KEEP=1 leaves the servers running.
set -euo pipefail
cd "$(dirname "$0")"
[ -n "${KEEP:-}" ] || trap 'docker compose -f ../shared/compose.yaml down -v >/dev/null 2>&1' EXIT
CONSENT_MODE=standard ../shared/start.sh
node tests/run.ts
