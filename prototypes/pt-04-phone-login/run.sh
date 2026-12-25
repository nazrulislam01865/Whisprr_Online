#!/usr/bin/env bash
# Clean start, all scenarios, then shut down. KEEP=1 leaves the servers running.
set -euo pipefail
cd "$(dirname "$0")"
VERSION=v1.31.1
SHA=8eb7dfbcffa88eeaabec0210a6280c736d5f8bad169eb36ac3e9251a3fb9692d
docker compose down -v --remove-orphans >/dev/null 2>&1 || true
rm -rf .run/config .run/templates && mkdir -p .run/config .run/mas .run/download .run/output
A=.run/download/mas-$VERSION.tar.gz
[ -f "$A" ] || curl -fsSL -o "$A" "https://github.com/element-hq/matrix-authentication-service/releases/download/$VERSION/mas-cli-x86_64-linux.tar.gz"
echo "$SHA  $A" | sha256sum -c --quiet
tar xzf "$A" -C .run/mas
cp -r .run/mas/share/templates .run/templates
[ -d node_modules ] || npm ci --no-audit --no-fund
node configure.mjs
[ -n "${KEEP:-}" ] || trap 'docker compose down -v >/dev/null 2>&1' EXIT
docker compose up -d --quiet-pull
node tests/run.ts
