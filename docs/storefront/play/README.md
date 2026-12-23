# llumi for Google Play

Prepared for the 2.0 Android update. The currently submitted app stays as it is while Google reviews it. [Google counts review time from the most recent submitted change](https://support.google.com/googleplay/android-developer/answer/9859654?hl=en).

![llumi. Voice-guided video camera. A sound wave crosses a blue viewfinder.](feature.png)

## Listing draft

**App name**

llumi

**Short description**

Frame yourself with spoken directions, tones and vibration as you film.

**Full description**

llumi helps blind and low-vision creators record videos independently. Put your phone on a stand or hold it in your hand. Listen for which way to move and feel a vibration when you're in frame.

**Plan your shot**

Choose a position and distance or describe the shot you want. Practise the controls in a spoken tutorial before filming.

**Check the light and background**

Get guidance on the light around you and hear which objects the camera detects. Optional scene descriptions run on your device after a model download. Estimates can be wrong.

**Choose what you hear**

Use spoken tips, tones or vibration. Connect earphones if you want to record your voice while listening to TalkBack. Your microphone can pick up speech playing from the phone speaker. Choose Video only with cues for guidance with a silent video.

**Review your take**

Listen to the recording, check your framing summary and decide whether to share it or try again. You can save a copy to your gallery or share a recording directly from llumi.

No login, ads or subscription. Camera analysis runs on your device. Google ML Kit may send technical diagnostics to Google. Live voice commands may use your device's online speech service. Optional model downloads contact Hugging Face and require storage and a compatible device.

## Assets and release checks

- [Play icon](icon.png) · [Feature graphic](feature.png) · [Graphic source](feature.svg)
- Run `scripts/export-play-store.sh` at the repository root to generate and check both files. It uses the same icon master and sapphire background as the Apple artwork.
- Capture the released Android screens on Android. Keep the [iPhone](../iPhone/) and [iPad](../iPad/) artwork for Apple.
- Keep package `com.vanguard.lumi`. Check the actual Android release against the copy before submission. Use a signed Play bundle with the approved upload certificate. The production Gradle task includes generic and dot-product ARM64 scene model libraries. Check latency and fallback on real devices.
- On Android, test lighting scan without a physical activity prompt. Verify TalkBack, earphone disconnects, microphone recordings and silent clips. Collect feedback with permission.
