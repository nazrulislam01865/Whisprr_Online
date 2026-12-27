#!/usr/bin/env bash
# Prepares everything for the phone tests, on a Mac or Linux. See README.md.
#   ./run.sh [app file]     the app file is needed the first time, and after each new version
set -euo pipefail
cd "$(dirname "$0")"
need() { command -v "$1" >/dev/null || { echo "Missing: $1. $2" >&2; exit 1; }; }
need docker "Install Docker Desktop and open it."
need node "Install Node.js 22.18 or newer: brew install node"
need adb "Install it with: brew install --cask android-platform-tools"
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' || { echo "Node.js is too old. It must be 22.18 or newer." >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker is not running. Open Docker Desktop, wait until it is ready, and try again." >&2; exit 1; }

echo "Starting the servers on this computer. The first time takes a few minutes."
../../services/matrix/dev.sh start
[ -d node_modules/matrix-js-sdk ] || npm ci --no-audit --no-fund

echo "Looking for the phone. If it asks to allow USB debugging, tap Allow."
adb wait-for-usb-device
for port in 8009 8080 9000 9100; do adb -d reverse "tcp:$port" "tcp:$port" >/dev/null; done
if [ $# -gt 0 ]; then
  echo "Installing the app."
  adb -d install -r -t "$1" || { echo "If another version is in the way, remove it with: adb uninstall online.whisprr.app" >&2; exit 1; }
fi
adb -d shell pm path online.whisprr.app >/dev/null || { echo "The app is not on the phone yet. Run: ./run.sh path/to/whisprr-phone-tests.apk" >&2; exit 1; }
adb -d shell am start -n online.whisprr.app/.MainActivity --ez phone-tests true >/dev/null

echo "Ready. Run the tests on the phone, in order. Keep this window open. Press Ctrl+C when finished."
# Keeps a Mac awake during the one-hour test.
if command -v caffeinate >/dev/null; then exec caffeinate -i node helper.ts; else exec node helper.ts; fi
