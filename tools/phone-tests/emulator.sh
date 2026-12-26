#!/usr/bin/env bash
# Runs the phone tests on an emulator, with a program playing the person. Needs the local system, a running emulator,
# the built app and its test app, and Playwright. Used by GitHub on every push.
set -uo pipefail
cd "$(dirname "$0")"
APK=../../apps/android/app/build/outputs/apk OUT=.run/results PACKAGE=online.whisprr.app
rm -rf "$OUT"; mkdir -p "$OUT"
[ -d node_modules/matrix-js-sdk ] || npm ci --no-audit --no-fund || exit 1

NODE_PATH=$(npm root -g) BROWSER=1 node helper.ts >"$OUT/helper.log" 2>&1 & HELPER=$!
trap 'cp .run/report.txt "$OUT/" 2>/dev/null; timeout 30 adb logcat -d >"$OUT/phone.log"; kill -9 $HELPER' EXIT
echo "Waiting for the emulator."
timeout 300 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done; settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0; svc power stayon true; wm dismiss-keyguard' || { echo "The emulator did not start."; timeout 10 adb devices; tail -30 /tmp/emulator.log; exit 1; }
echo "The emulator is ready."
adb install -r -t "$APK/debug/app-debug.apk" && adb install -r -t "$APK/androidTest/debug/app-debug-androidTest.apk" || exit 1
for port in 8009 8080 9000 9100; do adb reverse "tcp:$port" "tcp:$port" >/dev/null; done
until grep -qa "Helper ready" "$OUT/helper.log"; do kill -0 $HELPER || { cat "$OUT/helper.log"; exit 1; }; sleep 1; done

failed=0
part() { timeout "$2" adb shell am instrument -w -e part "$1" -e class $PACKAGE.PhoneTestsOnEmulator $PACKAGE.test/androidx.test.runner.AndroidJUnitRunner >"$OUT/$1.txt" 2>&1; }
passes() { echo "Running: $1"; part "$1" "$2"; grep -q "^OK" "$OUT/$1.txt" || { echo "FAILED: $1"; grep -E "FAIL |crash" "$OUT/$1.txt" | sort -u; failed=1; }; }
passes signing-in 400
passes chatting 400
part stopping 120 # ends the app on purpose
passes after-stopping 200
passes linking 400
passes recovering 600

adb shell run-as $PACKAGE cat no_backup/phone-tests/results.json >"$OUT/results.json"
node -e 'for (const [part, r] of Object.entries(JSON.parse(require("fs").readFileSync(process.argv[1])))) for (const c of r?.checks ?? []) if (/\d/.test(c.detail ?? "")) console.log("  " + part + ": " + c.text + " (" + c.detail + ")")' "$OUT/results.json"

# A new person signs up in the app itself, with the phone's real browser.
echo "Running: signing up on the screen, with Chrome"
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" >/data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome; am force-stop com.android.chrome'
adb shell pm clear $PACKAGE >/dev/null
screen() { adb shell 'uiautomator dump /sdcard/screen.xml >/dev/null 2>&1; cat /sdcard/screen.xml'; }
# The middle of whatever shows this text or name.
where() { screen | tr '>' '\n' | grep -E "(text|content-desc)=\"$1" | head -1 | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
sees() { for _ in $(seq "${2:-15}"); do [ -n "$(where "$1")" ] && { echo "  sees: $1"; return 0; }; sleep 1; done; echo "  FAIL does not see: $1"; return 1; }
tap() { sees "$1" && adb shell input tap $(where "$1"); }
picture() { adb exec-out screencap -p >"$OUT/$1.png"; }
enter() { adb shell input text "$1"; adb shell input keyevent KEYCODE_ENTER; }
sign_up() {
  local phone="+88017$(printf %08d $((RANDOM * RANDOM % 100000000)))" name="u$(date +%s)" code
  adb shell am start -W -n $PACKAGE/.MainActivity >/dev/null
  tap "Get started" && picture 1-welcome && tap "Mobile number" && enter "${phone#+880}" && sees "Check your messages" || return 1
  code=$(curl -fs -H 'content-type: application/json' -d "{\"phone\":\"$phone\"}" localhost:9100/code | sed 's/[^0-9]//g')
  tap "Verification code" && enter "$([ "$code" = 000000 ] && echo 111111 || echo 000000)" && sees "That code isn" && picture 2-wrong-code || return 1
  adb shell input keyevent KEYCODE_MOVE_END; for _ in 1 2 3 4 5 6; do adb shell input keyevent KEYCODE_DEL; done
  enter "$code"; sees "Make it yours" 60 || return 1
  picture 3-name
  # Closing the app midway must not lose the place.
  adb shell am force-stop $PACKAGE; adb shell am start -W -n $PACKAGE/.MainActivity >/dev/null
  sees "Make it yours" 30 && tap "Display name" && enter "Sam" && sees "Choose your username" || return 1
  tap "Username" && adb shell input text "$name" && sees "@$name is available" && picture 4-username && adb shell input keyevent KEYCODE_ENTER && sees "It’s quiet in here" && picture 5-chats || return 1
  # Opens again without a connection.
  adb shell am force-stop $PACKAGE; docker compose -f ../../services/matrix/compose.yaml pause gateway >/dev/null 2>&1
  adb shell am start -W -n $PACKAGE/.MainActivity >/dev/null; sees "It’s quiet in here" 30; local ok=$?
  docker compose -f ../../services/matrix/compose.yaml unpause gateway >/dev/null 2>&1
  return $ok
}
if ! sign_up; then
  echo "FAILED: signing up on the screen"; failed=1; picture failed
  screen | grep -oE '(text|content-desc)="[^"]+"' | head -40; adb shell dumpsys activity activities | grep -m3 topResumed; adb logcat -d -b crash | tail -15; adb logcat -d -s Whisprr | tail -5
fi
[ $failed = 0 ] && echo "All passed."
exit $failed
