#!/usr/bin/env bash
# Makes the APK for testers from the Google Play bundle: play-apk.sh in.aab out.apk
# The large models are in the bundle's asset pack, which only bundletool can put into an APK. Signed with the test key.
set -euo pipefail
version=1.18.3
sum=a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29
work=$(mktemp -d)
curl --fail --location --silent --show-error --retry 4 -o "$work/bundletool.jar" \
  "https://github.com/google/bundletool/releases/download/$version/bundletool-all-$version.jar"
echo "$sum  $work/bundletool.jar" | sha256sum -c -
java -jar "$work/bundletool.jar" build-apks --mode=universal --bundle="$1" --output="$work/app.apks" \
  --ks=android/app/debug.keystore --ks-key-alias=androiddebugkey --ks-pass=pass:android --key-pass=pass:android
unzip -p "$work/app.apks" universal.apk > "$2"
rm -rf "$work"
