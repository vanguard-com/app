# llumi handover

Written 2 January 2027 for the person, and their AI assistant, who takes over Google Play updates.

## Where things stand

| Place       | State                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| App Store   | 2.3 (build 31) is approved and live. Nothing to do.                                                                                        |
| Google Play | An older version is with Google for review. 2.3 is the next update.                                                                        |
| Code        | `main` is 2.3. Package and bundle ID are `com.vanguard.lumi` on both stores. Never change them.                                            |
| Test APK    | [lumi-latest.apk](https://github.com/vanguard-com/app/releases/download/android-latest/lumi-latest.apk), rebuilt on every merge to `main`. |
| Builds      | Expo team `projectvanguards-team`, project `lumi`. Expo holds the Android upload key.                                                      |

**Your job:** once Google approves the older version, upload the 2.3 bundle by following
[the Google Play steps](storefront/play/README.md). The owner decides when to send it for review.

## Access you need from the owner

- Google Play Console: an invitation with permission to manage releases and the store listing.
- Expo: an invitation to `projectvanguards-team`, to make new bundles.
- GitHub: write access to `vanguard-com/app`.

Ask for invitations to your own accounts. Do not share passwords or tokens in a chat.

## What the app does

Home opens a 5-lesson tutorial, the camera or Settings. The camera has 4 modes:

| Mode       | What it says                                                           | Main code                 |
| ---------- | ---------------------------------------------------------------------- | ------------------------- |
| Framing    | Which way to move the phone, with speech, tones and vibration          | `src/features/framing`    |
| Lighting   | Dim, backlit or uneven light, and a slow scan for a brighter direction | `src/features/lighting`   |
| Feedback   | How the face may look, head direction and posture                      | `src/features/feedback`   |
| Background | Objects in view, and a full description with the Describe button       | `src/features/background` |

Everything runs on the phone. The models ship inside the app, so nothing has to be downloaded first.
One stronger scene model (3.9 GB) is an optional download in Settings.

### Rules learned from testers

- Framing says one direction at a time: left or right first, then up or down, then closer or further.
  If the face is mostly out of the top or bottom, up or down comes first.
- While recording with the microphone, guidance is vibration only, so speech is not captured.
  Sound plays with earphones or in Video only. Do not assume people wear earphones.
- The fewer buttons, the better. Main buttons must be visible without scrolling at large text sizes.
- Objects can be named wrongly (a TV was once called an oven). The owner accepted this.
- Expression limits were tuned on photos. Loosening narrowed eyes, raised brows, lowered brows or
  open mouth labelled 13% to 28% of plain faces wrongly, so they stay strict.

Reasons for past choices are in [DECISIONS.md](DECISIONS.md).

## Working on the code

Node 22 and JDK 17. Then:

```sh
npm ci
npm run check
npm run release:check
```

Branch from `main`, open a pull request and merge when CI, the iOS archive, the Android build and the
Android launch test pass. The launch test opens the app on an emulator and uses every mode.

To raise the version, change `app.json` (`version` and `ios.version`), `scripts/check-release.cjs`,
`scripts/check-ios-release.py`, `docs/PRIVACY.md` and `docs/SUPPORT.md`.
Expo chooses the Android version code. Do not set it by hand.

### How the Play bundle differs

Google refuses a bundle whose main part is over 200 MB. `LUMI_MODEL_PACK=1`, set for production in
`eas.json`, moves the scene model and the 3 D-FINE object models to an install-time asset pack
(`plugins/withModelPack.cjs`). People still get everything in one install. An APK from plain
`assembleRelease` would miss those models when this is set. Use `scripts/play-apk.sh` to make one
from the bundle.

## Open points

1. **Expression model licence.** The EmotiEffLib model was trained on AffectNet, which is for
   non-commercial use. The owner said they would ask its authors. Keep the app free and check with the
   owner before adding ads, payments or sponsorship.
2. **Real phones.** 2.3 passed automated tests. The Play bundle still needs one install from Google
   Play on a real Android phone before it goes to everyone.
3. **A crash on one Android phone** was reported on an earlier version. Phone model and cause are unknown.
4. **Direction by vibration** is being built separately by the owner. Do not start it here.
5. Old pull requests 19, 25 and 26 are not part of 2.3. Their Play text and pictures show version 1.0.
