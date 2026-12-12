#!/usr/bin/env bash
set -euo pipefail
mkdir -p emulator-evidence
PKG=com.sportsdynasty.clubempire
adb install /tmp/dynasty-apk/SPORTS-DYNASTY-0.6.0-online.apk
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1
sleep 15
adb shell pidof "$PKG"
adb shell dumpsys activity activities > emulator-evidence/activities.txt
adb shell uiautomator dump /sdcard/dynasty.xml >/dev/null
adb pull /sdcard/dynasty.xml emulator-evidence/login.xml >/dev/null
adb exec-out screencap -p > emulator-evidence/login.png
adb logcat -d -s AndroidRuntime:E > emulator-evidence/crashes.txt
if grep -q "Process: $PKG," emulator-evidence/crashes.txt; then echo 'Native crash detected'; exit 1; fi
grep -E 'Giriş yap|Yeni hesap oluştur|İmparatorluğuna dön' emulator-evidence/login.xml >/dev/null
echo 'Installed, launched, login UI visible, no native crash on Android emulator.'
