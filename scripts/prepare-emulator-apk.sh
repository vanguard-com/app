#!/usr/bin/env bash
# Makes the copy of a release APK that the emulator check opens: prepare-emulator-apk.sh in.apk out.apk
#
# The APK holds ARM code only. The emulator translates it, and there Math.random returns numbers outside 0 to 1, so
# expo-router gives every navigator the same name and no page opens. The copy has the same native code, models and
# JavaScript, plus scripts/emulator-random.js in front. It is signed with a throwaway key and never published.
set -euo pipefail
in=$(realpath "$1")
out=$(realpath -m "$2")
work=$(mktemp -d)
mkdir -p "$work/assets" "$work/res"
NODE_ENV=production npx expo export:embed --platform android --dev false --reset-cache \
  --entry-file node_modules/expo-router/entry.js --bundle-output "$work/plain.js" --assets-dest "$work/res"
cat scripts/emulator-random.js "$work/plain.js" > "$work/all.js"
hermesc=$(find node_modules -path '*linux64-bin/hermesc' | head -1)
chmod +x "$hermesc"
"$hermesc" -emit-binary -O -w -out "$work/assets/index.android.bundle" "$work/all.js"
cp "$in" "$work/app.apk"
(cd "$work" && zip -q -0 app.apk assets/index.android.bundle)
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
"$tools/zipalign" -f -P 16 4 "$work/app.apk" "$out"
keytool -genkeypair -keystore "$work/key" -storepass android -keypass android -alias key -keyalg RSA -validity 30 -dname CN=emulator
"$tools/apksigner" sign --v4-signing-enabled false --ks "$work/key" --ks-pass pass:android "$out"
rm -rf "$work"
