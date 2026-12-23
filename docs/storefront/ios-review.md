# llumi 2.0 for App Store Connect

## Build selection

[Build 8](https://expo.dev/accounts/projectvanguard/projects/lumi/builds/60547db5-9a37-4359-ac55-231c98940e28) was built from [d159e56](https://github.com/vanguard-com/app/commit/d159e5685d8f0242089ee267557efd8d4898f1c6). It uses the previous branding and predates the audio choice in [PR 26](https://github.com/vanguard-com/app/pull/26). Check the App Review message and attachments before deciding whether a new binary is needed for the rejection. Shipping the new icon and recording controls requires a new binary.

For the rebranded build, keep iOS version 2.0 and bundle ID `com.vanguard.lumi`. Verify the build number in App Store Connect. Confirm the [iPhone](iPhone/) and [iPad](iPad/) panels against the selected build. The Review panel contains sample data. Keep the wide marketing banner out of screenshot slots.

## English listing draft

| Field    | Proposed text                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Name     | llumi                                                                                                                         |
| Subtitle | Voice-guided video camera                                                                                                     |
| Keywords | blind,low vision,voiceover,accessible,framing,lighting,vlog,selfie,creator,feedback                                           |
| Privacy  | [llumi 2.0 privacy policy](https://github.com/vanguard-com/app/blob/77a0c1434829e76a53dc6975d0861c054684a9a4/docs/PRIVACY.md) |
| Support  | [llumi 2.0 support](https://github.com/vanguard-com/app/blob/77a0c1434829e76a53dc6975d0861c054684a9a4/docs/SUPPORT.md)        |

### What's new

Lumi is now llumi. The redesigned camera keeps Flip separate from your recording controls. With VoiceOver on, choose whether to record your voice or make a silent video with guidance. Review shows your framing summary and tells you when your video has already been saved to Photos.

### App description

Frame yourself by ear. llumi helps blind and low-vision creators film videos with spoken directions, tones and vibration.

Choose where you want to appear in the shot and how close to be. Practise with spoken lessons before opening the camera. Listen for framing and lighting tips, check the background, or turn on feedback about visible movements and posture.

Use earphones to hear guidance while recording your voice. The microphone can pick up VoiceOver playing from a speaker. Choose Video only with cues to keep guidance on and save a silent clip.

Play your recording back and check your framing summary. Save to Photos with permission or share directly from llumi.

Camera analysis runs on your device. Optional scene descriptions require a model download and enough storage and memory. Estimates can be wrong. Google ML Kit may send technical diagnostics to Google. Live voice commands may use Apple's speech service. Model downloads contact Hugging Face.

No account, ads or subscription.

## Reviewer walkthrough for a replacement build

No login or demo account is needed. Use a physical device with a camera. To check microphone audio, grant microphone access. You can skip the optional scene models.

1. From Home, open Camera. With a face in view, move left or right to hear a framing cue.
2. Turn on VoiceOver. With microphone access enabled and the default Earphone cues setting, tap Record. Choose Video only, stop the recording and check the silent clip.
3. With earphones connected, try Use microphone. Speak a sentence, stop and play the clip. Check that the first word is clear. Test a lens switch separately and check that the clip remains playable.
4. Review a recording with and without permission to add videos to Photos. Check Save, Share and Retake. Retake removes the in-app copy. A Photos copy remains.
5. Open Settings → More → App information → Privacy policy to review face processing, retention, speech services and sharing.

These are steps to verify on hardware. Record the device model, OS, build and outcome. Include the exact Apple guideline, reproduction steps and verified change in the response to App Review.
