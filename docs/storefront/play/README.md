# llumi 2.3 on Google Play

Steps and text for whoever uploads the update, and for their AI assistant. Background is in
[the handover](../../HANDOVER.md). Nothing in this folder has been entered in Play Console.

![llumi. Voice-guided video camera. A sound wave crosses a blue viewfinder.](feature.png)

## Before you start

- Wait until Google finishes reviewing the version already submitted. Sending more changes can restart
  the wait, because [Google counts review time from the most recent change](https://support.google.com/googleplay/android-developer/answer/9859654?hl=en).
- Use only the signed bundle from Expo, described below. A bundle from GitHub Actions has a public test
  key and Play will refuse it.
- If the Play account is personal and was created after 13 November 2023, Google asks for a closed test
  with [at least 12 testers opted in for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
  before production opens. The Play Console dashboard says whether this applies.

## 1. Get the bundle

| Field              | Value                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Package            | `com.vanguard.lumi`                                                                                                              |
| Version            | 2.3.0                                                                                                                            |
| Version code       | 5                                                                                                                                |
| Build              | [Expo build 385ffb62](https://expo.dev/accounts/projectvanguards-team/projects/lumi/builds/385ffb62-1247-4aa5-8777-922adc6833b7) |
| Upload key SHA-256 | `0B:E9:56:02:C0:AF:8C:3B:86:D8:7D:E1:06:4B:DD:AF:FC:F7:41:33:5A:82:C9:54:CC:42:D0:31:5C:2E:D4:9D`                                |

Sign in to Expo as a member of `projectvanguards-team`, open the build and download the `.aab` file.
Expo keeps it until 1 February 2027, so save a copy. It is 669 MB and its SHA-256 is
`198ed5b215c9bc7887283d45d04fe6413af598a84e14a9771626ea64580e3aa5`.

This file was downloaded and checked on 2 January 2027. The upload key, version, permissions, target
API 36, 16 KB support and every model passed, and the main part is 83 MB. It has not been opened on a
phone yet, which is why step 2 matters.

In Play Console, open the app's signing page and compare the **upload key** fingerprint with the one
above. They must match. The separate app signing key belongs to Google and will differ. If the upload
key does not match, stop and tell the owner. Do not create a new app or a new key.

If Play says version code 5 is already used, make a new bundle, which gets the next number:

```sh
npm ci
npx eas-cli login
npx eas-cli build --platform android --profile production
```

To check a downloaded bundle, use Python 3, JDK 17 and [bundletool](https://github.com/google/bundletool/releases):

```sh
python3 scripts/check-android-release.py --play-aab llumi.aab --bundletool bundletool.jar \
  --upload-sha256 0be95602c0af8c3b86d87de1064bddaffcf741335a82c954cc42d0315c2ed49d --version-code 5
```

## 2. Try it from Play first

1. Create a release on the **Internal testing** track and upload the `.aab`.
2. Paste the release notes below.
3. Install it from the internal test link on a real Android phone (Android 10 or newer, 64-bit ARM).
   Uninstall any earlier test APK first, because its key is different. Uninstalling deletes its videos.
4. Check these, with TalkBack on and off:
   - The app opens, asks for permissions and reaches the camera.
   - Background names an object, then **Describe** gives a description. This proves the large models arrived.
   - Feedback and Framing both speak, and no mode says it is unavailable.
   - A video records, plays back with your voice and saves to the gallery.
5. If anything fails, note the phone model, the Android version and the last button pressed. Do not promote it.

## 3. Release it

1. Promote the same release to the closed or production track, as the dashboard allows.
2. Update the listing text and pictures below.
3. Review the Data safety answers below.
4. Ask the owner before you press the button that sends changes for review. Use a staged rollout if offered.

### Release notes

<!-- Play allows 500 characters. -->

```text
<en-US>
A new look and a much smarter camera.
• Framing tells you one move at a time: left or right, up or down, then closer or further.
• Background names what is in view, and Describe gives a full description. Nothing extra to download.
• Feedback describes how your face may look, such as happy, sad or surprised.
• Teach my face learns your own expressions, on your phone only.
• Quiet vibration guidance while you record.
</en-US>
```

## Listing text

**App name:** llumi

**Short description** (80 characters at most)

```text
Frame yourself with spoken directions, tones and vibration as you film.
```

**Full description** (4,000 characters at most)

```text
llumi helps blind and low-vision creators record videos independently. Put your phone on a stand or hold it in your hand. Listen for which way to move and feel a vibration when you're in frame.

PLAN YOUR SHOT
Choose where you want to appear and how close to be. Learn the sounds in 5 short spoken lessons before filming.

CHECK THE LIGHT AND BACKGROUND
Hear if the room is dim or the light is behind you, and turn slowly to find a brighter direction. Hear which objects the camera sees, or choose Describe for a full description of the scene. Both work on your phone with no extra download.

HEAR HOW YOU MAY LOOK
Turn on feedback about your head direction, posture and visible expression. Teach my face can learn your own expressions.

CHOOSE WHAT YOU HEAR
Use spoken tips, tones or vibration. While you record with the microphone, llumi guides you by vibration so its voice stays out of your video. Connect earphones to hear guidance too. Choose Video only for guidance aloud with a silent video.

REVIEW YOUR TAKE
Listen to the recording, check your framing summary, then save, share or try again.

PRIVACY
No account, ads or subscription. Camera analysis runs on your device. Google ML Kit may send technical diagnostics to Google. Live voice commands may use your device's online speech service. An optional stronger description model downloads from Hugging Face.

Estimates can be wrong. llumi describes how a face may look on camera and does not measure how you feel. Do not rely on it for navigation or safety. Requires Android 10 or later on a 64-bit ARM device. The app needs about 1 GB of storage, and about 500 MB more once you use Describe.
```

**Contact:** projectvanguard.sg@gmail.com ·
[Privacy policy](https://github.com/vanguard-com/app/blob/main/docs/PRIVACY.md) ·
[Support](https://github.com/vanguard-com/app/blob/main/docs/SUPPORT.md)

## Pictures

- [Icon, 512 × 512](icon.png) and [feature graphic, 1024 × 500](feature.png) are ready.
- Android screenshots of 2.3 come from
  [play-screenshots.zip](https://github.com/vanguard-com/app/releases/download/android-latest/play-screenshots.zip),
  which the Android workflow makes after each merge to `main`. It has phone, 7-inch and 10-inch folders.
  Look at each picture before uploading it.
- Do not use the [iPhone](../iPhone/) or [iPad](../iPad/) artwork, or the 1.0 pictures in pull request 19.
- `scripts/export-play-store.sh` rebuilds the icon and feature graphic.

## Data safety and content forms

The owner is responsible for these answers. Start from this table and check
[the full worksheet](../../STORE_PRIVACY.md) against the wording of the live form.

| Question                          | Answer to start from                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------- |
| Does the app collect data?        | Yes. Google ML Kit sends diagnostics even though llumi has no server.                           |
| Device or other IDs               | Collected by ML Kit, for analytics. Required, because it cannot be turned off.                  |
| App interactions, app performance | Collected by ML Kit, for analytics. Required.                                                   |
| Voice or sound recordings         | Live voice commands can use the phone's online speech service. Optional, for app function.      |
| Photos, videos, face data         | Processed on the phone. llumi does not send them anywhere. People can share a video themselves. |
| Is there an account to delete?    | No account exists.                                                                              |
| Ads                               | None.                                                                                           |
| Sharing, encryption and deletion  | Owner decides after reading the worksheet. Do not guess.                                        |

Ask the owner about the rating questionnaire, target age group and whether Google's
[AI-generated content policy](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en)
covers Describe. It writes a short description of a camera image with a fixed prompt and has no in-app
way to report a bad answer.
