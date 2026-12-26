#!/usr/bin/env bash
# Local system for development, on Linux or a Mac. Needs only Docker.
#   ./dev.sh start     start, keeping earlier data
#   ./dev.sh fresh     start again from empty databases, with new secrets
#   ./dev.sh code      show the latest simulated SMS code
#   ./dev.sh logs|stop
set -euo pipefail
cd "$(dirname "$0")"
VERSION=v1.31.1
in_node() { docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -e STANDBY -v "$PWD/..:/services" -w "/services/$1" "${@:2}"; }

prepare() {
  case "$(docker info --format '{{.Architecture}}')" in
    x86_64|amd64) ARCH=x86_64 SHA=8eb7dfbcffa88eeaabec0210a6280c736d5f8bad169eb36ac3e9251a3fb9692d ;;
    aarch64|arm64) ARCH=aarch64 SHA=e049fab16cd56bc6d57622becc9b1f8278b4582b8a898f58d0da2d42724f9333 ;;
    *) echo "This processor type is not supported." >&2; exit 1 ;;
  esac
  mkdir -p .run/login .run/sms
  local file=".run/login-$VERSION-$ARCH.tar.gz"
  [ -f "$file" ] || { curl -fsSL -o "$file.part" "https://github.com/element-hq/matrix-authentication-service/releases/download/$VERSION/mas-cli-$ARCH-linux.tar.gz"; mv "$file.part" "$file"; }
  echo "$SHA  $file" | { sha256sum -c --quiet 2>/dev/null || { echo "$SHA  $file" | shasum -a 256 -c --quiet; }; } || { rm -f "$file"; echo "The login server download is damaged. Please try again." >&2; exit 1; }
  tar xzf "$file" -C .run/login
  [ -d ../whisprr/node_modules/fastify ] || in_node whisprr node:22-alpine npm ci --omit=dev --no-audit --no-fund
  [ -f .run/config/whisprr.json ] || in_node matrix node:22-alpine node configure.mjs
}
wait_ready() {
  for _ in $(seq 60); do
    if curl -fs -o /dev/null http://localhost:9000/health && curl -fs -o /dev/null http://localhost:8009/health && curl -fs -o /dev/null http://localhost:8080/.well-known/openid-configuration; then echo "Ready."; return; fi
    sleep 1
  done
  echo "The servers did not start. Run ./dev.sh logs to see why." >&2; exit 1
}
case "${1:-}" in
  start) prepare; docker compose up -d --quiet-pull; wait_ready ;;
  fresh) docker compose down -v --remove-orphans; rm -rf .run/config .run/templates .run/sms; prepare; docker compose up -d --quiet-pull; wait_ready ;;
  code) tail -n 1 .run/sms/codes.txt ;;
  logs) docker compose logs --tail 200 ;;
  stop) docker compose down ;;
  *) sed -n '2,7p' "$0" ;;
esac
