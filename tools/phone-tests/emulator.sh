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

# Once more through the screen, with the phone's real browser.
echo "Running: sign-in on the screen, with Chrome"
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" >/data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome; am force-stop com.android.chrome'
adb shell pm clear $PACKAGE >/dev/null
adb shell am start -W -n $PACKAGE/.MainActivity >/dev/null; sleep 5
adb exec-out screencap -p >"$OUT/1-start.png"
screen() { adb shell 'uiautomator dump /sdcard/screen.xml >/dev/null 2>&1; cat /sdcard/screen.xml'; }
where() { screen | grep -oE "text=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 | sed -E 's/.*\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]"$/\1 \2 \3 \4/' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
rm -f .run/report.txt
at=$(where Run); [ -n "$at" ] && adb shell input tap $at
for i in $(seq 60); do sleep 5; [ "$i" = 1 ] && adb exec-out screencap -p >"$OUT/2-running.png"; [ -f .run/report.txt ] && break; done
adb exec-out screencap -p >"$OUT/3-finished.png"
grep -q "^1. Signing in: PASS" .run/report.txt 2>/dev/null || { echo "FAILED: sign-in on the screen"; grep -A12 "^1\." .run/report.txt; failed=1; }
[ $failed = 0 ] && echo "All passed."
exit $failed
