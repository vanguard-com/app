#!/usr/bin/env bash
# Run only on a fresh, dedicated emulator. No camera or media access is granted.
set -euo pipefail
test "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" = 1
adb shell getprop ro.product.cpu.abilist
adb install lumi-latest.apk
# React Native SoLoader looks inside the APK for the host x86_64 ABI.
# On the disposable Google APIs emulator, unpack the APK's own arm64
# libraries to its normal extracted library directory for ARM translation.
if [[ "$(adb shell getprop ro.product.cpu.abi | tr -d '\r')" = x86_64 ]]; then
  adb root
  adb wait-for-device
  apk=$(adb shell pm path com.vanguard.lumi | tr -d '\r' | sed -n 's/^package:\(.*\)\/base.apk$/\1/p')
  [[ "$apk" = /data/app/*/com.vanguard.lumi-* ]]
  unzip -q lumi-latest.apk 'lib/arm64-v8a/*.so' -d "$RUNNER_TEMP"
  adb shell mkdir -p "$apk/lib/arm64"
  adb push "$RUNNER_TEMP/lib/arm64-v8a/." "$apk/lib/arm64/"
  adb shell restorecon -R "$apk/lib"
  adb unroot
  adb wait-for-device
fi
mkdir -p shots
trap 'adb logcat -b crash -d | tail -60' ERR
adb shell wm size 1080x1920
adb shell wm density 420
adb shell cmd uimode night no
adb shell am start -W -n com.vanguard.lumi/.MainActivity
python3 scripts/play-navigate.py
