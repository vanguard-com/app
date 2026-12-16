#!/usr/bin/env bash
# Run only on a fresh, dedicated emulator. No camera or media access is granted.
set -euo pipefail
test "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" = 1
adb shell getprop ro.product.cpu.abilist
adb install lumi-latest.apk
mkdir -p shots
trap 'adb logcat -b crash -d | tail -60' ERR
for form in phone tablet7 tablet10; do
  case "$form" in
    phone) size=1080x1920; density=420 ;;
    tablet7) size=1200x1920; density=300 ;;
    tablet10) size=1600x2560; density=300 ;;
  esac
  adb shell wm size "$size"
  adb shell wm density "$density"
  adb shell cmd uimode night no
  sleep 2
  for page in welcome tutorial settings/recording settings/framing settings/sound settings/feedback-types settings/models settings; do
    adb shell am start -W -a android.intent.action.VIEW -d "lumi:///$page" -p com.vanguard.lumi
    if [[ "$page" = welcome ]]; then sleep 9; else sleep 3; fi
    adb shell dumpsys window windows | grep -E 'mCurrentFocus|mFocusedApp' || true
    adb shell pidof com.vanguard.lumi
    adb exec-out screencap -p > "shots/$form-${page//\//-}.png"
  done
done
