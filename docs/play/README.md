# Lumi AI App for Google Play

[Store copy and release notes](listing.md) · [Closed test guide](testing.md) · [Android review worksheet](review.md)

## Graphics

[Store icon](icon.png) · [Feature graphic](feature.png) · [Editable artwork](feature.svg)

![Lumi. Frame your shot by sound. A blue sound wave passes through a camera viewfinder.](feature.png)

The 512 × 512 icon uses Lumi’s original logo. The feature graphic is a 1024 × 500 RGB PNG in the app’s Blue and Ink palette. Its source uses Open Sans Bold.

## Android screenshots

[Phone](phone/) · [7-inch tablet](tablet-7/) · [10-inch tablet](tablet-10/)

These are unedited captures from the Lumi 1.0.0 Android test APK at [6dd8abd](https://github.com/vanguard-com/app/commit/6dd8abdb1cf991ec6db93c44ea6a5e51295ba8f5). The [capture run](https://github.com/vanguard-com/app/actions/runs/49705415992) used Android 14 with 1080 × 1920, 1200 × 1920 and 1600 × 2560 displays. It navigated with accessibility labels and skipped permissions. No camera scene, live detection or recording was simulated.

| Order | Screen   | Suggested alt text                                                                           |
| ----- | -------- | -------------------------------------------------------------------------------------------- |
| 1     | Welcome  | Choose Learn the controls, Listen again or Use camera now.                                   |
| 2     | Framing  | A spoken lesson explains how tones guide phone movement and vibrations signal face position. |
| 3     | Lighting | Learn how to check the light behind you and scan for a brighter direction.                   |
| 4     | Practice | Try the record button or a volume key without saving a video.                                |

## Using the assets

Use the numbered images in each device folder. Keep tester responses private and separate from this repository. The GitHub test bundle must never be submitted to Play. Verify the signed EAS upload key and remote version code against the existing Play listing.

## Repeating the capture

The [emulator workflow](../../.github/workflows/play-screens.yml) uses the latest main test APK and verifies the release asset digest before installing it. It can run manually once merged. Before merging, push changes to the capture scripts or workflow on the dedicated `tools/lumi-play-capture` branch. Routine listing edits do not need an emulator.

Keep the emulator run limited to onboarding and practice. In a [separate experiment](https://github.com/vanguard-com/app/actions/runs/49706059939), tapping Open camera with permissions skipped left the Android emulator on Practice. Test this flow on an ARM64 phone with permissions both granted and skipped. Check that the user can reach Subject and Settings, return to the camera, record speech and play it back without audible framing cues. A passing capture alone cannot verify these behaviors.
