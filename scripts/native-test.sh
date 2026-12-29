#!/usr/bin/env bash
adb root; sleep 6; adb wait-for-device
adb shell mkdir -p /data/local/tmp/m
adb push -q photo.bin /data/local/tmp/m/ >/dev/null
for f in dfine-s-android dfine-l-android dfine-rooms-android; do adb push -q "assets/models/$f.tflite" /data/local/tmp/m/ >/dev/null; done
for d in out/*/*; do
  v=$(echo "$d" | cut -d/ -f2); a=$(echo "$d" | cut -d/ -f3)
  adb push "$d" "/data/local/tmp/$v-$a" >/dev/null
  timeout 150 adb shell "cd /data/local/tmp/$v-$a && chmod 755 t && LD_LIBRARY_PATH=. ./t $v /data/local/tmp/m/*.tflite 2>&1; echo RESULT exit \$?"
done
adb logcat -d | grep -E " tflite  :" | grep -v Gms | sort -k6 | uniq -c -f 5 | tail -30
true
