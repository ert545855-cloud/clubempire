#!/usr/bin/env bash
set -euo pipefail
apk="$1"
out="$2"
pkg=com.sportsdynasty.clubempire
mkdir -p "$out"
test -s "$apk"
adb wait-for-device
adb shell input keyevent 82
adb install -r "$apk"
adb logcat -c
adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1
for i in $(seq 1 30); do
  if adb shell pidof "$pkg" | grep -q '[0-9]'; then break; fi
  sleep 1
done
sleep 12
adb shell pidof "$pkg" | grep -E '[0-9]'
adb shell dumpsys activity activities > "$out/emulator-activity.txt"
grep -E '(mResumedActivity|topResumedActivity|ResumedActivity)' "$out/emulator-activity.txt" | grep -F "$pkg"
adb exec-out screencap -p > "$out/emulator-launch.png"
adb logcat -d -t 3000 > "$out/emulator-log.txt"
if grep -A 12 'FATAL EXCEPTION' "$out/emulator-log.txt" | grep -q "Process: $pkg"; then exit 1; fi
echo "APK installed; application in foreground; no fatal app exception found."
