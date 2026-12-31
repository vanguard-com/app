# Lumi technical decisions

Each entry: what was decided, why, and what it affects. Newest phase at the bottom of each section.
Package versions checked on 2026-10-15.

## Platform and toolchain

### D1. Expo SDK 57 (React Native 0.86.3, React 19.2.3)

Latest stable SDK at project start. New Architecture only (legacy architecture removed from React
Native). Expo Go cannot run Lumi; a development build is required (custom native modules).

### D2. Minimum iOS 16.4, not 16.0

`ExpoModulesCore` in SDK 57 declares iOS 16.4 as its minimum, so 16.0 cannot build. Every phone
that runs iOS 16 can update to 16.4 or later (iPhone 8 and newer), so the supported phone list is
the same. Set with the built-in `expo.ios.deploymentTarget` property, because the
`expo-build-properties` `ios.deploymentTarget` option is deprecated since SDK 56.
Android minimum is API 29 (Android 10), set with `expo-build-properties`.

### D3. Peer versions pinned to SDK 57

npm auto-installed newer optional peers of Expo Router (Reanimated 4.7, Worklets 0.13, react-dom
19.3) that do not match SDK 57. They are pinned to the SDK versions (Reanimated 4.5.1, Worklets
0.10.1, react-dom 19.2.3) because native modules autolink whatever is in `node_modules`.

### D4. React Native Testing Library 13, not 14

RNTL 14 made `render` async. Expo Router 57's `renderRouter` test helper still calls it
synchronously, so screen tests use RNTL 13 with `react-test-renderer` 19.2.3.

## Camera and machine learning stack (planned, confirmed per phase)

### D5. VisionCamera v5 replaces two packages named in the brief

`react-native-vision-camera` is now v5, a rewrite on Nitro Modules. Its frame processors run on
`react-native-worklets` (Software Mansion, already part of SDK 57) through
`react-native-vision-camera-worklets`. The brief's packages belong to v4:

| Brief                         | Replacement (v5)                                                | Why                                                                             |
| ----------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `react-native-worklets-core`  | `react-native-vision-camera-worklets` + `react-native-worklets` | v5 does not use worklets-core                                                   |
| `vision-camera-resize-plugin` | `react-native-vision-camera-resizer` 5.2.3                      | Official v5 plugin (Metal / Vulkan). Old plugin last released 2024, requires v4 |

v5 frame outputs also accept a `targetResolution`, so frames can be requested small at the source.

### D6. Face detection

`react-native-vision-camera-face-detector` 2.1.0 (ML Kit, classification, landmarks, contours)
supports VisionCamera v5. Confirmed compatible on paper; verified on device in Phase 2.

### D7. Pose detection: MoveNet Lightning on `react-native-fast-tflite` (approved 2026-10-15)

No maintained ML Kit pose plugin exists for VisionCamera v5. `react-native-vision-camera-mlkit`
lists pose as a future roadmap item; v4 pose plugins have not been updated since 2024. Proposal:
run Google's MoveNet SinglePose Lightning TFLite model (Apache 2.0, 17 body keypoints) through
`react-native-fast-tflite`, which Lumi already needs for object detection. One runtime, two models.
Approved by owner. Model file, licence and source are recorded here in Phase 4.

### D8. Other packages (versions at project start)

| Area                     | Package                    | Version                    | Notes                                                           |
| ------------------------ | -------------------------- | -------------------------- | --------------------------------------------------------------- |
| Object detection runtime | `react-native-fast-tflite` | 3.0.1                      | Nitro based, Android min SDK 26                                 |
| Scene description        | `llama.rn`                 | 0.12.9 stable, 0.13.0-rc.7 | Compatibility with SmolVLM2 and Gemma 3n checked before Phase 5 |
| Tones and panning        | `react-native-audio-api`   | 0.13.6                     | Needs `react-native-worklets` 0.7 or newer (SDK has 0.10.1)     |
| Voice commands           | `expo-speech-recognition`  | 57.1.1                     |                                                                 |
| Volume buttons           | Lumi module (D23)          | n/a                        | `react-native-volume-manager` removed in Phase 1, see D23       |
| Settings storage         | `react-native-mmkv`        | 4.3.2                      | Nitro based                                                     |

## Design and accessibility

### D9. Camera overlay opacity 0.8, not 0.6

`surfaceOverlay` backs text drawn over the live camera feed. Over a fully white frame (a white
wall, a bright window), `rgba(0,0,0,0.6)` gives white text only 5.7:1 and secondary text 3.4:1,
below the 7:1 rule. 0.8 gives 12.6:1 and 7.5:1. The contrast test checks this worst case.

### D10. Light mode tokens

The brief fixed only background, primary text and accent for light mode. Added:

| Token           | Light value                | Contrast on white / on surface         |
| --------------- | -------------------------- | -------------------------------------- |
| `surface`       | `#F2F2F5`                  |                                        |
| `textSecondary` | `#3C3C43`                  | 10.9:1 / 9.8:1                         |
| `good`          | `#05553C`                  | 8.9:1 / 7.9:1                          |
| `adjust`        | `#8A5A00` (same as accent) | 5.9:1 / 5.3:1 (icons and borders only) |
| `problem`       | `#991B1B`                  | 8.3:1 / 7.4:1                          |

Light accent `#8A5A00` is 5.9:1 on white, so it is never used for text. No text colour reaches 7:1
on an `#8A5A00` fill either, so light mode primary buttons use a surface fill with an accent border.
Status colours are only used for borders and icons; status words always use primary text.

### D11. "Max 4 controls per screen"

Applied to every screen except the camera, whose 6 zones are defined in the brief. The Back button
is not counted. Settings are therefore split into 4 groups (Sound and speech, Live feedback,
Camera and recording, More) with at most 4 controls each. An automated test renders every screen
and fails if this rule, or label / role / hint on any control, is broken.

### D12. Custom header with 60 pt Back button

Native stack headers draw a back button smaller than 60 pt, so headers are hidden and each screen
uses `ScreenHeader` with a 60 pt Back button in the top left corner.

### D13. Routes

`app/settings/` is a folder (one file per settings group) instead of a single `settings.tsx`.
Onboarding lives at `/welcome` inside the `(onboarding)` group.

### D14. Orientation

Portrait and landscape are allowed app wide (needed for the camera). If testers find rotation of
the other screens disorienting, they can be locked to portrait with `expo-screen-orientation`.

### D15. Multi-value settings use the "adjustable" role

VoiceOver users swipe up or down to change verbosity, cue type, voice speed and similar settings,
and double tap steps forward. On/off settings use the "switch" role.

## Privacy

### D16. Android backup off

`android:allowBackup="false"` so settings and recording stats never leave the phone through
Google backup. Users lose settings when moving to a new phone; acceptable for v1.

### D17. iOS backup exclusion for model files (Phase 5)

Apple's storage guidelines reject apps that let large re-downloadable files go into iCloud backup.
Model files will be stored in the app's documents area and marked "exclude from backup".

### D18. Export compliance

`ITSAppUsesNonExemptEncryption = false`: Lumi only uses the operating system's HTTPS to download
model files, which is exempt. This skips the export compliance question on every TestFlight build.

### D19. Speech recognition: on device first, Apple / Google servers as fallback

Owner decision (2026-10-15), replacing the brief's "no audio leaves the phone" rule for speech
only: working voice features on every phone matter more than keeping speech on the phone.

- Lumi asks for on device recognition whenever the phone supports it (`supportsOnDeviceRecognition`).
  On device is faster, works offline and has no time limit.
- Otherwise the phone's own speech service may send audio to Apple (iPhone) or Google (Android)
  servers and returns text. Lumi never receives or stores that audio.
- Cost: none. Both services are free system features with no API key or billing. Apple limits
  server recognition per device and per app per day, and to about 1 minute of audio per request,
  so long recordings restart recognition before each minute ends (pace feedback, Phase 4).
- Android 13+ phones can download an offline English pack (`androidTriggerOfflineModelDownload`);
  Lumi will offer it once during onboarding (Phase 7) so those phones stay on device. A system
  dialog popping up on the camera screen would be disorienting, so Phase 1 does not trigger it.
- iPhone needs the speech recognition permission (server mode). Android only needs microphone.
- Video, images and camera analysis still never leave the phone.
- Privacy policy and store listing updated. Store privacy answers get a final check in Phase 8:
  App Store "Data Not Collected" should still hold because Lumi itself never receives the audio;
  Google Play's form may need "voice recordings, processed ephemerally".

## Phase 1: cues, camera, recording

### D23. Volume button: Lumi's own native module instead of `react-native-volume-manager`

`modules/lumi-hardware-buttons` (Expo local module, Swift + Kotlin). The library in the brief was
removed because:

1. On iOS its volume listener switches the shared audio session to "ambient", which cannot record,
   so it would break video sound and voice commands.
2. It detects presses through volume changes, so presses do nothing at maximum or minimum volume,
   and every press changes the user's volume.
3. App Store guideline 2.5.9 rejects apps that alter the behaviour of the volume buttons through
   workarounds. Apple's approved way for camera apps is `AVCaptureEventInteraction` (iOS 17.2+):
   the volume does not change, no volume overlay appears, and it also supports the Camera Control
   button on newer iPhones.

iPhones on iOS 16.4 to 17.1 (iPhone 8 / X that cannot update) have no volume button control; the
record button and voice commands still work, and the record button hint stops mentioning volume.
Android wraps the activity's key handling while the camera screen is open, consumes volume key
presses (volume unchanged) and reports one press per release.

### D24. Microphone attached to the camera only while recording

VisionCamera holds the microphone whenever its video output has audio enabled, which would block
speech recognition, and "start recording" must be heard before recording starts. So Lumi enables
audio on the video output when recording starts and removes it when recording stops. Starting
therefore takes about half a second to a second; the start earcon plays only once recording has
really started. Voice commands pause during recording by default (brief 7.7); the setting "Voice
commands while recording" keeps them on, which may or may not work alongside camera audio on a
given phone (to test).

### D25. One iOS audio session for everything

`playAndRecord` category, `videoRecording` mode, options `defaultToSpeaker` (loudspeaker instead
of the quiet earpiece), `allowBluetoothA2DP` (Bluetooth earphones play cues while the phone's own
microphone records, instead of switching to the low quality call microphone) and `duckOthers`.
VisionCamera's capture session reconfigures the shared session when it adds audio, so Lumi
re-applies its setup after every camera configuration and after recording starts. Speech
recognition is started with the same category. Haptics during recording are allowed
(`allowHapticsAndSystemSoundsPlayback`); a faint buzz may be audible in recordings (to test).

### D26. Photos permissions

- iOS: add-only access (`NSPhotoLibraryAddUsageDescription`); Lumi never reads the photo library.
- Android: all `READ_MEDIA_*`, `READ_EXTERNAL_STORAGE` and `ACCESS_MEDIA_LOCATION` permissions are
  blocked. Google Play restricts apps that request photo / video read access without needing it.
  Android 10 to 12 still need `WRITE_EXTERNAL_STORAGE` (declared with `maxSdkVersion` 32) for
  `expo-media-library` to save; Android 13+ needs no permission to add a video.
- Saving uses `expo-media-library/legacy` `saveToLibraryAsync`, which works with add-only access.

### D27. Audio library configuration

`react-native-audio-api` config plugin with background audio and the Android foreground service
turned off (its defaults turn them on, and App Store review rejects unexplained background audio),
and FFmpeg turned off (smaller app; Lumi only synthesises tones).

### D28. Voice commands

- Phrases from brief 7.7 plus a few natural variants, always at least 2 words ("save video", not
  "save"), because VoiceOver / TalkBack read button labels out loud and the microphone could hear
  them. A test fails if any label, hint or message in `en.ts` contains a command phrase.
- The recognizer is paused while Lumi speaks and its results are ignored while a screen reader
  announcement is estimated to be playing, so Lumi never obeys itself.
- Phase 1 handles start / stop recording, switch camera, save video, retake video and help. Other
  commands are recognised and answered with "That command comes in a later update".

### D29. Screen reader adaptation

When VoiceOver / TalkBack is on, cue words are sent as screen reader announcements instead of
Lumi's own speech, so two voices never talk over each other and the user's screen reader voice
and speed are used. Cues that only repeat what the screen reader already says are skipped.

### D30. Review in Phase 1

Recordings move from the camera's temporary folder into Lumi's documents folder. Review offers
Save (to Photos, asks for add-only access the first time) and Retake (deletes Lumi's copy). Play,
Share and statistics arrive in Phase 6.

## Defaults chosen (change in Settings or tell me to change the default)

| Setting                        | Default                             | Reason                                                            |
| ------------------------------ | ----------------------------------- | ----------------------------------------------------------------- |
| Live feedback                  | Off (confirmed by owner 2026-10-15) | Fewer cues while a new user learns framing; turned on in Settings |
| Cues during recording          | Vibration only                      | Cues on the loudspeaker would be recorded into the video          |
| Camera                         | Front                               | Most users film themselves                                        |
| Announce recording time        | Every 30 seconds                    | From the brief                                                    |
| Voice commands while recording | Off                                 | From the brief                                                    |
| Model downloads on mobile data | Off                                 | From the brief                                                    |

## Devices and workflow

### D20. iPhone and iPad, iPad full screen only (owner decision 2026-10-15)

`supportsTablet: true` and `requireFullScreen: true`. iPadOS restricts camera access when an app
shares the screen in Split View or Slide Over, so Lumi opts out of iPad multitasking and always
runs full screen. Layouts use flexbox and corner anchoring, so they scale to iPad sizes. App Store
needs iPad screenshots too (13 inch iPad), see STORE_LISTING.md.

### D21. One branch and one pull request per phase

Branch names `phase-N-short-name`, created from `main`. If the previous phase is still in review,
the next phase branches from it and its pull request targets `main` once the previous one merges.
Merging a pull request into `main` publishes a new Android test APK automatically.

### D22. Contact

Support and privacy contact: projectvanguard.sg@gmail.com. Privacy policy URL is a placeholder
(the public GitHub copy of docs/PRIVACY.md) until the owner's domain is ready.

## Later phases (to be filled in)

- Phase 8 excludes development launcher/menu native modules and removes development network
  permissions from preview/production. See D52 and RELEASE.md.

- Microphone sharing between recording and live voice analysis (Phase 4)
- Gemma licence notice and Gemma 3n vision support in `llama.rn` (Phase 5)
- Scene description benchmark results (Phase 5)

## v2 options

- Direct YouTube upload with the YouTube Data API. Needs Google OAuth app verification, so v1 uses
  the system share sheet, which already reaches YouTube, TikTok, Instagram and WhatsApp.

### D31. Phase 2 is face-first

Whole-body and object tracking are deferred. Subject setup offers only working face detection. Camera has four controls; settings moved into subject setup. See PHASE_2.md for detector, coordinate and zoom decisions.

### D32. Automatic Photos saving

Superseded: automatic saving is now optional and off. See [Second tester round](#second-tester-round).

Every completed recording attempts an add-only Photos save. Denial/failure preserves the local recording for Review retry. Retake does not delete a saved Photos copy.

### D33. Phase 2 validation and merge

Use a separate phase branch and PR APK artifact. Keep the PR unmerged until the owner confirms phone tests. ML Kit iOS compilation uses an unsigned device target, since arm64 simulator binaries are unavailable upstream.

## Phase 3: lighting

### D34. One camera analysis output per mode

Lighting uses `react-native-vision-camera-worklets` 5.2.3 with the existing Worklets runtime. Its 2 Hz processor samples the camera's Y plane and detects faces from that same frame. Framing keeps the existing native detector. They are never attached together: Android CameraX supports only one ImageAnalysis use case. No additional resize plugin is needed for a CPU luminance grid: native preview-sized YUV buffers plus fixed-grid sampling avoid copying full RGB frames to JavaScript. Native converters align both face bounds and sampled pixels to preview coordinates.

### D35. Relative motion scanning and honest brightness limits

`expo-sensors` (SDK 57) supplies fused gyroscope attitude only while the user requests a scan. iOS motion permission is explained before prompting. Relative yaw is sufficient for returning to a sampled direction; no location or compass permission is requested. Pixel luminance is affected by automatic exposure, so a scan suggests a brighter sampled direction and face lighting is checked again afterward. It does not claim a lux measurement. Coverage, contrast, sensor freshness and timeout checks prevent unsupported success claims. Initial thresholds require phone calibration.

### D36. Camera guidance modes and controls

Phase 3 exposes only implemented Framing and Lighting modes, plus an explicit light-scan toggle in Lighting. This uses the original camera exception of at most six controls; other screens keep the four-control limit. Changing to Lighting replaces the framing analysis output and pauses automatic zoom, keeping scan scale stable. Lighting cues retain the shared cue engine and recording audio settings. See PHASE_3.md and TESTING.md for implementation limits and acceptance checks.

## Phase 4: feedback

### D37. Separate Feedback camera mode, same-frame face and pose analysis

Feedback is an explicit third camera mode at 5 Hz, with one analysis output, independent type toggles and the existing off-by-default master switch. ML Kit landmarks/classification supply the head-facing and smile estimates. The approved D7 MoveNet Lightning model is bundled (source, licence and checksum in assets/models and PHASE_4.md) and runs through fast-tflite 3.0.1 with the v5.2.3 GPU resizer. Aspect-preserving padding and native camera conversion tie the pose to the tracked face. Low confidence and unsupported GPU/model paths are reported as unavailable. Head-facing and 2D posture are estimates requiring calibration; do not claim measured gaze or medical posture accuracy.

### D38. Protect video audio with post-recording voice measurements

The brief permits post-recording voice analysis when microphone sharing is unreliable. This cloud session cannot verify sharing on physical iOS/Android phones. The recommended fallback was chosen while an optional preference question remained unanswered: no independent microphone recorder runs beside video capture. Review offers local audio extraction and RMS/pitch measurements; pace additionally needs on-device file recognition (Android 13+). Recorded clips never use server speech recognition. Existing D19 system-service fallback for live commands is unchanged. Independent pitch advice remains Detailed-only. Document and test missing metrics instead of inventing values. Experimental live voice capture can be a separate device-validated change.

### D39. Feedback history and speech ownership

Only aggregates for the latest 20 recordings persist in MMKV. No frames, raw landmarks, PCM, transcript or individual voice pitch samples are retained. Temporary WAV chunks are cleaned after analysis/cancel/failure. A recognizer lease prevents file transcripts from being interpreted as commands. Retake removes the app recording and its history entry, preserving any Photos copy.

## Phase 5: background recognition

### D40. One shared Framing/Background analysis stream

Background detection is bundled COCO SSD MobileNet, Apache 2.0, through the existing fast-tflite runtime. Framing's face detector now runs inside the same frame output at 12 Hz, with object inference at 1 Hz; Lighting and Feedback replace that output as before. This preserves Android's single ImageAnalysis constraint while allowing priority 3 warnings during Framing. Two observations establish a stable object, with a 2.5-second expiry. COCO has no window/bookshelf category, so backlight is described as a bright area, possibly a window. See PHASE_5.md for provenance, evidence and phone calibration requirements.

### D41. Verified, pinned Standard and Gemma vision builds

Checked npm latest `llama.rn@0.13.0-rc.8` and its published source on 23 October 2026. Its upstream core is llama.cpp b11804 (`c7fc5094179bf8a9c73c18593db714f8da41a402`) and contains the Gemma 3n MobileNetV5 vision encoder. Official ggml-org and Unsloth Gemma builds remain text-only. The community `shreyashmakadia/gemma-3n-E2B-it-vision-GGUF` conversion supplies a vision-only projector with the documented layer-scale fix, preserving the requested Gemma model family.

Hugging Face access became available during validation. Standard and Detailed model/projector pairs were downloaded, all four publisher SHA-256 hashes matched, and both performed actual image inference with CPU llama-mtmd-cli b11804 using the app's context/image-token limits. Exact reviewed revisions, filenames, sizes and hashes are committed in `assets/models/scene-models.json`; the app downloads only those immutable revisions. Installation additionally validates vision support in the actual mobile runtime before activation. Community conversion provenance, its Google source commit and the licence notice are in PHASE_5.md, model information and About. Phone inference and performance remain acceptance requirements.

### D42. Optional downloads, licences and memory limits

Standard is SmolVLM2 500M (Apache 2.0); optional Detailed requests Gemma 3n E2B. Gemma is provided under and subject to the Gemma Terms of Use found at https://ai.google.dev/gemma/terms, including the prohibited use policy at https://ai.google.dev/gemma/prohibited_use_policy. The same required notice is in About and model installation information. No Gemma weights are distributed in the repository. Detailed uses a community GGUF conversion and quantization by shreyashmakadia of Google Gemma 3n, with source and modifications documented in PHASE_5.md. The user reviews terms before explicitly confirming a download; Google does not endorse Lumi. Combined sizes are pinned from verified publisher metadata: 545,593,888 bytes for Standard, 3,906,704,128 for Detailed. Wi-Fi default, 20-percent progress announcements, cancellation, native streaming SHA-256 and iOS backup exclusion apply to both files. Gates require 3/8 GiB RAM for Standard/Detailed and a 1 GiB storage reserve; unsupported phones keep the bundled list. Local requests release context memory afterward. No paid/cloud AI is used.

### D43. Scene benchmark observations

The hidden phone benchmark records the exact revision, device/OS, total and component timings, and output for each installed model using the same gallery photograph. Only the latest 20 result records persist locally, with an explicit Clear action; photos are never retained in results. Gallery originals remain untouched.

| Model                  | Physical phone tested          | Time and quality result                                         |
| ---------------------- | ------------------------------ | --------------------------------------------------------------- |
| Standard SmolVLM2 500M | None in this cloud environment | Not measured; five-second target unverified                     |
| Detailed Gemma 3n E2B  | None in this cloud environment | Pair hashes and CPU vision verified; phone results not measured |

Native model-source inspection and a real CPU COCO detector smoke check are documented in PHASE_5.md. They are not substitutes for these phone results. Populate this table from the hidden screen before Phase 5 acceptance.

#### Linux compatibility baseline, 23 October 2026

Actual local inference on TensorFlow's public Grace Hopper JPEG, using official llama-mtmd-cli b11804, Intel Xeon Platinum 8573C, four CPU threads, context 2048, image-token setting 256, maximum 96 output tokens and temperature 0.1. Both GGUF pairs and the CLI archive were checksum verified. Runs reused OS file cache; these totals include process/model loading, image encoding and generation, **exclude app hash verification and camera capture**, and are not phone benchmarks.

| Model    | Measured wall time | Actual output                                                                                                                                                                                                                                                                                                        |
| -------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard | 5.368 s            | “The background is a blue wall with an American flag.”                                                                                                                                                                                                                                                               |
| Detailed | 28.848 s           | “The background features a large American flag to the left, partially obscuring a blue backdrop. A gold-colored rope with tassels is draped behind the flag. The lighting appears to be somewhat flat, with no strong shadows, and the background is not entirely clear, with some areas appearing slightly darker.” |

This proves that the pinned Gemma conversion has a working vision path with the shared core. It does not prove mobile wrapper behavior, phone latency or general accuracy. Standard produced an inaccurate person caption with a more complex prompt variant; its final prompt keeps the background task concise, while Detailed uses explicit instructions to avoid describing or identifying the person. The app always prefaces descriptions with an uncertainty notice. Test several real filming scenes and keep the object-list fallback. Standard's five-second phone target remains unverified. Detailed gets a 120-second watchdog rather than Standard's 45 seconds so slower optional inference can finish or be cancelled by the user.

### D44. System sharing for v1, direct YouTube upload deferred

Phase 6 uses Expo Sharing's native share sheet with the saved local MP4/MOV, the matching video MIME type and iOS UTI. The receiving app controls whether it appears and what posting steps follow. YouTube, TikTok, Instagram and WhatsApp can be used when their installed versions accept the video. No receiving-app list, upload promise, login, API key or network upload is implemented in Lumi. A resolved share promise can mean cancellation or handoff; it never proves a published video. Direct YouTube Data API upload remains a v2 option requiring Google OAuth app verification. No cost or new cloud-data processing is introduced.

### D45. Local save precedes sharing; Photos is optional

VisionCamera output moves into Lumi's documents folder before the automatic Photos attempt and before navigation to Review. Share and “post video” therefore use a saved app copy even when Photos add-only permission is denied or the Photos save failed. They do not repeat a Photos prompt. Review's Save action retries Photos explicitly and skips duplicate saves once successful. The original local video survives playback, sharing and cancelled sheets; Retake removes only Lumi's copy and its history entry. Sharing checks file existence/size/type, guards duplicate operations, pauses command recognition through a speech lease, and prevents opening a sheet after Review loses focus. iPad presentation uses Expo Sharing's native handling.

### D46. Four Review actions, separate playback and local voice analysis

Review uses the brief's Play/Retake/Save/Share controls. To keep the four-control limit, Phase 4's optional Voice analysis button moves to the playback screen beside Pause/Play and From beginning. Review's spoken analysis command opens that screen directly. Playback preserves original audio, is local-only, cannot run during voice analysis, and pauses on background/navigation. Voice commands suspend through buffering/playback/share sheets as well as recorded-file recognition. They resume only when paused/active and after any native file-recognition lease is released, so recorded command phrases cannot operate the app. Contextual help lists the commands available on each screen. The default of no command microphone during filming is retained; the existing opt-in remains in Settings. Physical-phone audio routing and speech shutdown still need acceptance.

### D47. Review percentages include measured coverage

Phase 6 adds time-weighted face-in-frame and face-lighting aggregates to the existing latest-20 recording summaries in memory/MMKV. Face bounds must be entirely inside the visible preview to count as in frame. Fresh Framing observations run at the existing face cadence; same-frame brightness is reused at 1 Hz in Framing/Background and 2 Hz in Lighting without a second camera analysis output. Feedback mode retains its existing metrics and explicitly leaves framing/lighting unmeasured; Lighting does not invent framing data. Invalid/missing face lighting, disabled metrics and long detector gaps are excluded. Every percentage reports measured seconds, and a dark tail is cleared by gaps/unavailable data. Only aggregates persist, not boxes, raw pixels or transcripts. Duration stops at the Stop request (or spontaneous completion), excluding file finalization and permission delays; it remains an estimate rather than decoded media metadata. Thresholds and phone accuracy remain pending.

### D48. Guided onboarding and explicit access choices

Phase 7 replaces the Welcome placeholder with four short narrated lessons, one access page per camera/microphone/speech/add-only Photos permission, then safe practice. The quick Camera path remains optional. Access pages never request permission until Allow; skipping leaves existing OS grants unchanged. A local `permissionsReviewed` settings flag prevents automatic camera/Photos flows from re-prompting reviewed/skipped access after relaunch. Explicit App access/Save can retry. Old installs receive the default flag without resetting preferences. iOS uses the speech-only permission API; Android explains the microphone dependency. Explanations are cancellable before OS presentation. Already presented native requests retain shared ownership across app deactivation/re-entry and cannot open duplicate dialogs; returning pages read the final state. Replay keeps existing settings/models/clips and returns to More. No new permission, analytics or network data flow is added.

### D49. Shared accessible controls and responsive camera actions

Standard headers focus the accessible native heading, with an announcement fallback, instead of relying on per-page calls. Custom narrated pages and Review own their announcements. Navigation honors Reduce Motion. Focusable 60-point controls wrap text; switches stack their state at large font sizes. Disabled controls retain full text contrast with a dashed border/disabled semantics. Value feedback uses the shared cue engine and current volume/rate, avoiding duplicate native reader announcements. The version control now has a button role and hint. At font scale above 1.4 or screen height below 520 points, the existing Camera controls form a scrollable list over the unchanged live preview; at most six controls and one analysis output remain. Settings stays under Subject per D31. This layout is implemented and unit audited; physical large-text/reader acceptance remains pending.

### D50. Preserve sensing while reducing React work

Framing callbacks still drive every tone/zoom/statistics observation; React publishes semantic guidance changes, with debug boxes capped at 4 Hz and cadence UI updated only in debug. The simulated 100-packet regression requires all observations and at most four additional renders for unchanged guidance. Equal feedback observations reuse UI state; its disabled watchdog is stopped. Background expiry publishes once rather than replacing empty arrays every 500 ms. Recording cue policy is applied before microphone attachment and startup confirmation, with root synchronization including the starting phase; it no longer depends on a later React effect. Permission explanations stop when capture starts. No cadence/accuracy threshold or model is substituted. Analysis cadence is not preview fps; actual 30 fps, battery, heat and Phase 5 model latency require phone measurements.

### D51. Volume practice uses a permitted preview on iPhone

The existing public `AVCaptureEventInteraction` module supports volume capture while a camera session runs (iOS 17.2+); its capability flag alone does not supply such a session. Guided access therefore precedes practice. When Camera is granted, practice opens a visible preview with an empty output array and enables iPhone volume capture only after native preview start. It has no video/audio/frame-analysis output and never creates a recorder or file. Android can handle practice volume keys independently. Denied access, unsupported iOS versions, reader key shortcuts or camera errors retain button practice and Continue. Focus/background cleanup stops preview/key handling; the real Camera requires a new Record action. No private volume APIs or new native modules are introduced. Native key behavior and the transition to real recording remain phone acceptance items.

## Phase 8: store readiness

### D52. Explicit native release profiles and artifact checks

Keep the existing development client for Metro builds. Preview and production exclude the actual
launcher/menu modules through Expo's Podfile/Gradle autolinking options and strip development
schemes, iOS local-network/Bonjour and Android overlay access. Release network policy disallows
arbitrary cleartext. A clean prebuild is required on profile changes. Both standalone Android
APK/AAB and an unsigned iOS Release archive are checked in GitHub. Android native ELF/zip 16 KB
alignment and merged permissions are checked. CI Android artifacts use the template test key;
the iOS archive is unsigned. Neither is a signed-store acceptance result. EAS production remains
store distribution with remote build counters; Play submission defaults to internal/draft. No
accounts, credentials, paid service or store submission were created.

### D53. Retain ML Kit with accurate SDK metrics disclosure

Owner decision, 24 October 2026: “Keep ML Kit and disclose its metrics.” Google's ML Kit terms
and Android/iOS disclosure pages confirm images/results are processed locally but SDK diagnostics
and utilization metrics can leave the device. The existing face dependency is retained. This
updates the original blanket no-analytics/no-data-collected requirement for its vendor metrics;
Lumi adds no advertising, app analytics service or media-upload backend. Camera explanations,
About, policy and listing now disclose the SDK. D19 live-system-speech fallback remains approved;
saved-file voice recognition remains local-only.

The Phase 8 privacy worksheet supersedes the old D19 suggestion that not receiving audio in
Lumi automatically justifies Apple's Data Not Collected label. Store forms must account for
SDKs, recognition providers and model-host request logs, including provider retention/linkage.
Ephemeral processing is not assumed. Final signed SDK privacy report and console forms remain
release steps, not inferred attestations.

### D54. Truthful store copy and owner-controlled distribution

List face-only framing, estimated head direction/posture/lighting, post-recording voice measures,
optional 546 MB / 3.91 GB downloads, and native sharing that the receiving app controls. Do not
promise body/object framing, exact gaze/lux, perfect scene descriptions, proven five-second phone
latency or completed accessibility acceptance. Retain existing opaque Night/Amber icon and adaptive
assets; real device screenshots and a Play feature graphic remain owner release assets. Final
website URLs and store account IDs are not invented. Privacy wording distinguishes explicit
sharing, system Photos/cloud sync and iOS backup from Lumi's local camera analysis.

Owner URL decision, 24 October 2026: use the existing public GitHub privacy policy until the
website is ready. Store metadata also points at the new GitHub support page once merged.
Verify anonymous access after merge; no website deployment or extra hosting is required now.

Release profiles explicitly build Android arm64-v8a, matching CI and supported phones;
development also allows x86_64 emulators. The template's 32-bit defaults are removed because
llama.rn itself filters those ABIs and cannot provide a working scene runtime for them.

### D55. Recording startup belongs to the active Camera lifetime

Post-Phase 8 release hardening found a reproducible race: Camera's background effect stopped
only an already confirmed recording, while microphone attachment, recorder creation and native
start could complete after departure. Recorder attempts now retain ownership through pending
work/cancellation, invalidate startup on focus/activity loss or unmount, and reject inactive
or overlapping Record requests. A late native start is cancelled using that recorder's public
API, with Stop as a fallback. Terminal events are accepted once for their owning attempt;
stale events cannot reset a newer recording or duplicate saves. Configuration waiters clear
their timers on completion/cancellation. An early terminal event cannot revive recording state
when its start promise subsequently resolves.

Confirmed recordings still stop and retain the local clip. Review notification waits for an
active Camera; unmounted Camera callbacks cannot navigate. Automatic Photos checks/explanations
have an abort signal so departure cannot open a new dialog. A cancelled attempt retains the
local copy and Review's Save retries explicitly; cancellation is not reported as a permission
denial. An OS dialog already displayed cannot be withdrawn and may deactivate the app: its
eventual grant still completes that requested Photos save. Real camera/microphone cleanup,
hardware interruptions and audio routing still
require the TESTING.md phone checklist. No dependency, native module, network service, store
credential or new feature phase is introduced.

## Premium Clear Day look and motion

Owner asked for the Clear Day mockups plus an Apple-like, more premium feel in the style of Emil
Kowalski, with functionality first. Light mode now uses a faint blue page (#F3F6FB) with white
cards, a soft shadow and the existing 3:1 border, so every control still has a visible edge for
low vision users. Buttons, rows and info panels gained Ionicons from `@expo/vector-icons` (icons
are decorative and hidden from screen readers; labels are unchanged). List rows read leading
icon, label, value, chevron like iOS settings. Switches use an iOS style track whose knob slides,
and the On/Off word stays beside it so colour is never the only signal. Empty Review and
Playback screens show a centred placeholder.

Motion is small and fast: presses scale to 0.97 in 120 ms and settle in 200 ms on a strong
ease-out curve, switches slide in 180 ms, and nothing moves when Reduce Motion is on. Releasing
a press always returns to full size, even if the control became disabled mid-press. A disabled
primary button drops its blue fill so its dashed border shows it is unavailable. The camera
Subject button stacks its icon above the text so it never overlaps Record. `expo-asset` was
added because `expo-font` (used by the icons) needs it; neither adds a native permission or a
network service.

## Tester feedback after 2.0

Owner approved 7 fixes from tester feedback, then a stronger bundled model.

- Lighting judges the face and room together. A face alone no longer reports “too dark”, because skin
  tone changes its brightness. Backlight needs a near-white source behind the face or a silhouette.
  Faces under 35/255 are still dark. Thresholds need phone checks across skin tones and rooms.
- After a face leaves the picture, guidance names the side it left by for up to 8 seconds, then
  returns to the sweep instruction. A face that vanishes mid-picture never gets a direction.
- “Raise phone” and “Lower phone” replace “Tilt”, matching the slide used for left and right.
- Home has a direct Approvals button. Camera says “Needs approval” and still opens approvals.
- Each lesson has at most 3 short sentences.
- 2 matching movements can produce “You may look angry” or “You may look surprised”. Smiles take
  precedence. PRIVACY.md describes this as appearance on camera, never a reading of feelings.
- Camera icons, padding and side bar are smaller. Touch areas remain at least 72 points.

EfficientDet-Lite2 (Apache 2.0, 7.2 MB) replaces COCO SSD MobileNet (4 MB). Source, SHA-256 and tensor
contract are in `assets/models/efficientdet-lite2.json`. Both know the same 80 object types. On 160
indoor COCO val2017 photos, counting 706 objects over 0.5% of the photo and excluding people:

| Model and app threshold    | Objects found | Names something absent |
| -------------------------- | ------------- | ---------------------- |
| COCO SSD MobileNet at 0.55 | 25%           | 12%                    |
| EfficientDet-Lite2 at 0.50 | 46%           | 5%                     |

Lite2 took about 2.5 times longer on a desktop CPU (40 ms against 16 ms). It still runs once per
second. Speed and heat on phones are unmeasured. A 600-type Open Images SSD found 4% of the same objects and was
rejected.

### Keeping TalkBack and VoiceOver out of recordings

Testers rarely use earphones, so a microphone take with a screen reader on now does 3 things.

- Recording starts 2.5 seconds after the sound choice (was 1.2), once the reader has read Stop.
- Everything except Stop is hidden from the reader. Stop keeps one label and state for the whole take
  and has no hint. Flip and status are therefore unreachable by touch with a reader on. Voice
  commands still work if the owner has enabled them while recording.
- Stop no longer cuts the clip. It used to remove the last second, which could remove real speech.

Notifications read aloud, and Stop being read again when someone touches it to find it, can still be
heard. Needs phone checks on both platforms.

### Stronger objects, sad and scared, one camera layout

The owner asked for a stronger object model and allowed an app of up to 1 GB.

D-FINE large (Apache 2.0, trained on Objects365 then COCO) now runs first, with D-FINE medium and then
EfficientDet-Lite2 as backups. The owner chose large after seeing these results. Same 160 photos and 706
objects as above:

| Model and app threshold              | Size   | Objects found | Names something absent |
| ------------------------------------ | ------ | ------------- | ---------------------- |
| EfficientDet-Lite2 at 0.50 (before)  | 7 MB   | 46%           | 5%                     |
| D-FINE large as bundled at 0.65      | 61 MB  | 72%           | 5%                     |
| D-FINE medium as bundled at 0.65     | 41 MB  | 65% to 67%    | 6%                     |
| D-FINE large at 0.65, not compressed | 124 MB | 73%           | 6%                     |
| D-FINE medium at 0.60, uncompressed  | 78 MB  | 73%           | 6%                     |
| YOLOX large at 0.60                  | 217 MB | 66%           | 7%                     |
| D-FINE medium, 365 types, at 0.60    | 78 MB  | 65%           | 15%                    |

- On a computer, bundled large takes about 1.5 times as long as bundled medium. Extra large (97 MB,
  compressed the same way) finds 73% with 5% absent and takes about 2 times as long as medium.
- RF-DETR Large (Apache 2.0) finds 73% with 5% absent, uncompressed. Its XL sizes need a paid licence.
- Uncompressed rows stretch the photo. The bundled rows use the letterbox the app uses. They cover
  the TensorFlow Lite 2.17 runtime on iPhone and a newer one.
- The 365-type version named absent things too often for people who cannot check the screen.
- Only convolutions are 8-bit. With 8-bit fully connected layers too, TensorFlow Lite 2.17 returned
  wrong objects while a newer runtime did not. Always check a converted model on both.
- The postinstall script gives models over 16 MB 2 threads on iPhone and 4 on Android.
- After each check llumi rests for at least twice as long as the check took. 2 checks in a row over 1 second
  move the phone to the next lighter model until the app closes. A failed load does the same.
- Results stay on screen for 2.5 seconds plus the time of the last check, so a slower phone does not lose
  its list between checks.
- Phone speed and heat are unmeasured.

“You may look sad” needs raised inner brows with lowered mouth corners. “You may look scared” needs raised
brows, wide eyes and stretched lips. Thresholds are untested on real faces. Disgust is left out.

New users see Approvals before Home. Continue asks for each access in turn and never blocks on a
refusal. Approvals moved from Home and More to the top of Settings.

The owner compared a redrawn eclipse with stars against the 2.0 glass ring and kept the 2.0 look.

Small phones no longer get a side bar. Every phone has Home and Tools on top, with modes, Record and Flip
along the bottom.

### Second tester round

Many blind users do not own or wear earphones, so no cue may depend on them.

- Each direction has its own beep count or pitch: 1 beep left, 2 right, 1 high up, 1 low down, 3 quick for
  distance. Left and right used to differ only by ear, which a phone speaker cannot show. Light scan uses
  the same left and right signals.
- Beeps and speech play on the speaker while recording only when the clip has no microphone track. That
  covers Video only and refused microphone access. Takes with a microphone keep vibration, plus sound when
  earphones are in. Pause cues stays silent.
- When no face is found on the back camera, Framing, Lighting and Feedback say so. Framing and Feedback
  suggest Flip camera. Framing no longer names the side a face left by on the back camera, because brief
  glimpses kept switching between that message and this one. The front camera still names the side.
- Finished videos stay in llumi until the user chooses Save. “Save videos to Photos automatically” is off by
  default. Retake, Back and the back gesture ask before leaving an unsaved video. A clip left unsaved when
  llumi closes reopens in Review.
- The Home appearance icon shows the current mode: moon for dark, sun for light, phone for device colours.
- The tutorial has 5 lessons with 1 Hear example button each, which plays the real sounds. The practice page
  is gone. The last lesson ends with Open camera. Approvals open only if camera access is missing.
- Camera and recording settings now has 5 controls, 1 more than other settings pages, for the Photos switch.

Beep loudness and clarity on phone speakers are unmeasured.

### First run, glass and steadier framing

- A new user reads 1 short list and taps Continue once. The phone's own questions then follow each other
  with no speech between them. iOS and Android do not let an app accept them for the user. Details about
  Google ML Kit and speech services stay in About llumi and the privacy policy. Approvals in Settings keeps
  a button per access.
- “Face not found” used to flash whenever guidance changed, when the detector missed a frame or gave the same
  face a new ID. The screen and speech now keep the last message until the new one settles or the face has
  been gone for 1 second. Tones and zoom still stop at once. The first second says “Looking for your face”.
- A face with a new ID is followed only at a similar size in the same place, so a bystander is not.
- The face outline follows the face up to 10 times a second without redrawing the camera screen.
- Camera controls use Apple's Liquid Glass on iOS 26 and later, and a see-through dark panel elsewhere. Both
  carry a tint that keeps white text at 7:1 over a white picture. Increase Contrast and Reduce Transparency
  bring back solid panels.
- The 4 modes have equal widths.
- One glass surface is used on every dark page: a clear face, light along its edges, a soft glow inside and a
  shadow below. It has no gradient across it. Coloured light sits behind pages so the glass has something to show.
  Main actions and the chosen mode are see through blue glass (solid blue on white pages), and rows carry a white icon on a raised blue tile.
- White text keeps 7:1 on glass over a white picture, and edges keep 3:1. That is why camera glass is darker than
  Apple's own. Coloured light, stars and clear camera glass disappear with Increase Contrast or Reduce
  Transparency.
- Faint fixed stars appear on Home and first run only.

Liquid Glass over a live camera and the timing of the phone's questions are untested on a real iPhone.

### 2.1: live build 11 feedback

Testers of 2.0 (build 11) said expressions were too few, Background did not work and Framing gave up or down
before left or right when a side was cut off.

**Background.** Large ran first and its speed on phones had never been measured. An object had to be seen
in 2 checks, checks rested for twice their own length, and a sighting was forgotten after 2.5 seconds. A check over
1.25 seconds could therefore never confirm anything, and 1 second meant a 4 second wait. The spoken list also
restarted its 1.5 second timer and was cut off whenever the list changed, so a shifting list was never read out.

- Every phone starts with D-FINE small. 2 checks under 380 ms move it up to large, which keeps loading behind
  small. 2 checks over 1 second move down: large, small, then EfficientDet-Lite2. Large is not retried until the app reopens.
- An object scored 0.75 or more is listed after 1 check (2% wrong). Others need 2. The first 2 checks follow
  each other closely, and memory grows with check time.
- A changing list is read after at most 1.5 seconds, is never cut off, and the next one waits 6 seconds.
- Coming back to Background reuses the loaded model. The debug overlay shows the model and time per check.

| Model at 0.65 | Size  | Objects found | Names something absent | Server time, iPhone runtime version |
| ------------- | ----- | ------------- | ---------------------- | ----------------------------------- |
| D-FINE small  | 28 MB | 62%           | 7%                     | 269 ms                              |
| D-FINE large  | 61 MB | 72%           | 5%                     | 527 ms                              |

Medium is gone. Times on a phone are still unmeasured.

**Framing.** The face detector's box ends before the ears and hair, so a side looked cut off before the app
noticed. The box now counts 8% extra on each side and on top, and 3% below. The order is fixed: a face wider than 60% or
taller than 80% of the picture (since build 23, except for a close shot), a cut side, a cut top or bottom, then distance,
then centring with sideways first.

**Expressions.** Looks needed 2 strong movements at once and thresholds had never been checked on real faces.
They also stopped above 12 degrees of turn, 15 degrees of tilt (a phone held low) or with 2 people in view. We measured 916
faces from Open Images with human labels, using the app's own crop and models:

| Label (faces)  | 2.0 names it | 2.1 names it | 2.1 when it rises above the usual face |
| -------------- | ------------ | ------------ | -------------------------------------- |
| Angry (23)     | 0%           | 30%          | 35%                                    |
| Sad (34)       | 0%           | 9%           | 21%                                    |
| Crying (15)    | 0%           | 27%          | 33%                                    |
| Scared (13)    | 0%           | 8%           | 15%                                    |
| Surprised (50) | 10%          | 42%          | 42%                                    |
| Laughing (207) | 37%          | 59%          | 59%                                    |

- 12% of 277 faces without an expression label now get a look, 17% with the lower limits. Some of them do look
  that way, so the true error is lower but unknown.
- Thresholds were chosen on these same photos, and several groups are small. Labels are rough and include
  children, side views and drawings. Someone holding a clear expression for the camera should do better, but that is untested.
- A small extra model (`face-looks.tflite`) supplies the looks, because the 52 movement scores alone could not
  separate angry faces (0.61, where 0.5 is chance, against 0.83 with it).
- Faces may turn or tilt up to 25 degrees. The largest face is read when others are in view.
- New: disgusted, big open smile, half smile. Tongue out and puffed cheeks were tried and dropped: the
  models score tongues little better than chance and cheeks not at all.

**Back camera.** The same fixes apply. The owner confirmed that people use it to film others and their surroundings,
rarely themselves, so left and right stay as they are. This replaces the earlier advice to choose Flip camera.

- Expressions, lighting and posture describe the person in the picture and no longer give them orders.
- Background names the main person too, since that is not the user.
- With nobody in the picture, Framing and Lighting say so once and then stay quiet. Lighting still judges the room.

## Teach my face

A 27 MB face model (`facial-emotion-recognition` on PyPI) was tried for sad and scared. With both set to flag 5% of
faces without an expression label, it found 6% of sad and 0% of scared faces, against 21% and 38% for the bundled
93 KB model. It was not added.

Teach my face replaces Calibrate face. The user holds a relaxed face, then sad, scared, angry and surprised. The app
averages 10 readings of 59 scores for each and saves them on the phone. A taught look is named when the face is
clearly nearer to it than to the relaxed face or to another look. A look too close to the relaxed face is asked for
once more, then left out. Front camera only, since the back camera films someone else.

- Scores are saved, never pictures or landmarks, and Forget my face deletes them.
- Measuring starts after the spoken instruction ends, so blind users do not have to time it.
- Thresholds are starting values. Nothing here has been measured on a phone or with several readings of one person.

## Say how a face may look more often

The owner prefers a possible look over silence. A look now needs less proof, above all when it rises above how the
same face usually looks, and smiles add "You look happy". On faces within 25 degrees in the same photo set:

| Limits                           | Sad (22) | Crying (11) | Scared (9) | Angry (16) | Faces with no expression label that get a look |
| -------------------------------- | -------- | ----------- | ---------- | ---------- | ---------------------------------------------- |
| 2.1                              | 14%      | 36%         | 11%        | 44%        | 16%                                            |
| New, any face (nearest tested)   | 32%      | 45%         | 22%        | 50%        | 23%                                            |
| New, above the usual face (same) | 64%      | 55%         | 33%        | 50%        | 48%                                            |

The last row applies only once a face changes from its usual look, so a steady plain face should be named less often than 48%.
That is not measured, because the photos show each person once. Another public model (face-api, 330 KB) was no better: 12%
of sad and 0% of scared faces, against 21% and 38% for ours with both flagging 5% of faces without a label.

## The scene model comes with the app

A tester found scene descriptions only after opening Tools and downloading a model, which is too many steps for a
blind user. The owner chose a larger app over a download. Builds now include SmolVLM2 500M (546 MB), and Describe
scene sits on the camera screen in Background.

- iPhone reads the model inside the app. The runtime needs a real file on Android, so the first description makes one
  copy, which is spoken. This uses the space twice.
- Gemma stays an optional download of 3.9 GB. The owner considered removing it and kept it. llumi switches to it after
  the download, and Use this model only shows when there is another model to switch to.
- Speed and memory use on phones are not measured.

## A second face model for sad and scared

Six EmotiEffLib models were compared with ours on the same photos, in grey as the app sees them, with each wrongly
flagging 5% of faces without a label. The app now includes `enet_b0_8_best_vgaf` (16 MB) for sad and scared only.

| Look (photos)      | Ours | EmotiEffLib | Used        |
| ------------------ | ---- | ----------- | ----------- |
| Sad or crying (49) | 35%  | 51%         | EmotiEffLib |
| Scared (13)        | 38%  | 54%         | EmotiEffLib |
| Angry (23)         | 52%  | 30%         | Ours        |
| Surprised (50)     | 54%  | 32%         | Ours        |

With all the app's rules, on faces within 25 degrees:

| Limits                   | Sad (22) | Crying (11) | Scared (9) | Surprised (44) | Faces with no label that get a look |
| ------------------------ | -------- | ----------- | ---------- | -------------- | ----------------------------------- |
| Before, any face         | 32%      | 45%         | 22%        | 48%            | 23%                                 |
| Now, any face            | 45%      | 55%         | 33%        | 45%            | 23%                                 |
| Before, above usual face | 64%      | 55%         | 33%        | 48%            | 48%                                 |
| Now, above usual face    | 68%      | 64%         | 33%        | 41%            | 42%                                 |

- The groups are small and the limits were set on these photos, so real results can be lower. The scared gain is
  not certain.
- A face saved with Teach my face before this change must be taught again, because it lacks the 2 new scores.
- **Licence:** the code is Apache 2.0, but the weights have no stated terms and were trained on AffectNet, which is for
  non-commercial research and education. The owner chose to include the model because llumi is non-commercial, and is
  asking the authors. Remove it if they refuse, or before llumi earns money.
- Speed on phones is not measured. The authors report about 60 ms on a 2021 Samsung Fold 3.

## Both face models vote on surprised, and answers hold steady

A tester on an iPhone found surprised hard to detect, angry hard to tell from scared, and sad named only now and then.

- **Vote:** a small set of weights combines the 15 scores of both face models into one surprised score. It was measured
  only on photos left out of its fitting, 8 times over, with plain faces named as often as before.

| Look (photos)  | One model each | With the vote |
| -------------- | -------------- | ------------- |
| Surprised (41) | 46%            | 63%           |
| Scared (6)     | 50%            | 50%           |
| Sad (30)       | 47%            | 47%           |
| Angry (13)     | 62%            | 62%           |
| Plain (208)    | 23% named      | 23% named     |

- The surprised gain has a 95% range of 7 to 29 points. It counts "surprised or scared", which llumi says when both have
  enough, because wide eyes and raised brows fit both. That happens on about 4% of photos.
- Voting on sad, angry or scared was tried and dropped: it named more plain faces, or caught fewer angry and scared ones.
- **Steady answers:** 3 of the last 5 readings must agree before an expression is named or cleared. When the readings keep
  switching between 2 looks, llumi names both. Photos cannot measure this; it needs a phone.
- Teach my face is suggested once, because a person's own examples are the best way to tell angry from scared.
- The vote needs the emotions model. If that model is removed, go back to the looks model alone with limits 0.2 and 0.18.

## Quick mode switching

A tester's iPhone crashed when he switched camera modes very quickly in 2.2 (16), and Background then stayed on "Live
object check paused". No crash report arrived, so the cause below comes from reading the code, not from a crash log.

- Every tap rebuilt the camera session and started loading that mode's models again, 27 to 61 MB for objects and 20 MB for
  faces, while earlier loads were still running. Now one load runs at a time, a late one is reused, and loaded models stay
  while the camera screen is open.
- The camera follows the chosen mode at once for one tap, then at most once a second. The button and speech still
  answer every tap.
- Leaving Background cleared the failure count, so coming back never reloaded a model that had stopped working. Now llumi
  reloads it by itself, first after 4 seconds, and tries a lighter model if that fails too.

## Reliability fixes after an outside review

A second review of 2.2 found these faults. Each was checked in the code before it was fixed.

- **Background:** a broken model answer was read as an empty room, and failures slower than 1.5 seconds were ignored. Both now
  count as failures, so llumi says it is trying again and reloads the model.
- **Expressions:** an old answer could stay for as long as new readings disagreed. It now goes unless 2 of the last 5
  readings still support it.
- **Stop:** pressing Stop while a recording was still starting did nothing. It now cancels and says so. A held volume button cannot
  cancel, because it repeats.
- **Lighting:** a washed out face or picture was called good. "Too bright" now needs 40% of the face, or 80% of a picture with
  no face, to be almost pure white. These limits are untested on phones.
- **Loading:** objects, faces, posture and scene descriptions share 1 queue, so they never load together.
- **Recording:** the last second is kept.

### Models tested

MobileFaceNet from OpenCV Zoo (4.8 MB, published 88% on RAF-DB) was compared on our photos, with every model wrongly flagging
5% of plain faces. It was **not added**.

| Look (photos)  | Small FER | EmotiEffLib | MobileFaceNet, grey |
| -------------- | --------- | ----------- | ------------------- |
| Angry (23)     | 52%       | 30%         | 48%                 |
| Sad (34)       | 21%       | 35%         | 9%                  |
| Scared (13)    | 38%       | 54%         | 23%                 |
| Surprised (50) | 54%       | 32%         | 62%                 |

Colour did not help it: 52%, 9%, 23% and 60%.

**EfficientViT B1 and B3** (Apache 2.0, 19 and 159 MB) name doors, windows, stairs and signs, which D-FINE cannot. On labelled ADE20K
photos, with a region of at least 1% of the photo, they were **not added** because llumi's other objects are wrong only 5% of the time:

| Named  | B1 finds | B1 names one that is absent | B3 finds | B3 names one that is absent |
| ------ | -------- | --------------------------- | -------- | --------------------------- |
| Door   | 49%      | 32%                         | 45%      | 29%                         |
| Stairs | 43%      | 31%                         | 59%      | 17%                         |
| Window | 74%      | 17%                         | 63%      | 20%                         |

B1 was run on 283 photos and B3 on 135. Stricter limits lowered the errors but missed most doors and stairs.

**LFM2.5-VL 450M** by Liquid AI **replaces SmolVLM2 500M** for scene descriptions. Both got the same question on 20 photos
that were not used to write it, through `llama.node`, the desktop version of our phone runtime:

| Model          | Size   | Listed objects named correctly | Absent from the labels | Time per photo, 2 server threads |
| -------------- | ------ | ------------------------------ | ---------------------- | -------------------------------- |
| SmolVLM2 500M  | 546 MB | 22                             | 3                      | 50 s                             |
| LFM2.5-VL 450M | 482 MB | 33                             | 1                      | 32 s                             |

- The old question made LFM2.5-VL list coordinates and numbers, so the question is new. Such an answer is now rejected and
  llumi reads its measured object list instead.
- The smaller Q4_0 file named 8 absent objects on 30 photos against 2 for Q8_0, so Q8_0 is used.
- The licence allows free use, and commercial use by companies under $10 million a year in revenue. Its text is in
  `assets/models/LICENSE-LFM2.5.txt`.
- Android deletes the old model's copy the first time a description is asked for.
- Speed, memory and quality on phones are not measured.

### Build 22 feedback: large text, distance and furniture

- **Bottom bar.** At large text sizes Background slid past the edge of the scrolling bar. The bar no longer scrolls: all
  buttons fit in 1 row, or in 2 rows of 2 when text is about 1.3 times normal size or more.
- **Tutorial and approvals.** Next, Open camera and Continue stay fixed below the page. The lesson picture shrinks or goes
  first when space is short.
- **Distance.** A face that fills the picture now hears "Too close. Move phone back." before any sideways direction.
- **No objects.** The old line sounded like a failure. The new one says the background is not clear and offers Describe.
  When a face covers most of the picture, it says so.
- **Furniture.** COCO has no lamps, cabinets, pictures, pillows, carpets or mirrors. D-FINE small trained on Objects365
  (Apache 2.0, 28 MB) now runs in the same check as the main model. EfficientDet phones go without it.

15 of its 365 types are used. Types and limits were chosen on 358 ADE20K photos, then checked on 400 others with the bundled
file on TensorFlow Lite 2.17. Of 421 objects covering at least 1% of the photo, 94% were right:

| Type    | Right | Photos with it where it was found |
| ------- | ----- | --------------------------------- |
| Lamp    | 90%   | 97%                               |
| Picture | 91%   | 82%                               |
| Cabinet | 93%   | 61%                               |
| Pillow  | 89%   | 100%                              |
| Carpet  | 97%   | 78%                               |
| Mirror  | 89%   | 74%                               |

- The table counts every size, so its numbers are lower than 94%. Desks (79% right) and bins (63%) were left out after
  that second check. Fans, stoves, baskets and washing machines had 6 or fewer examples there.
- Curtains, walls and windows are not among its types. Describe covers those.
- A check now takes longer, so a phone needs 580 ms or less for small and furniture together before it tries large. Phone
  speed, heat and memory with both models are not measured.

### Both face models decide disgusted

Disgusted shipped without an accuracy number, because our photo set has no disgusted label. The owner supplied a page of
stock photos. All 15 real faces on it went through the app's crop, models and limits. The emotions model already scored
disgusted, but llumi ignored it. Now disgusted is named when the looks model gives 0.08 or the emotions model gives 0.6.

| Photos                             | Before | Now  |
| ---------------------------------- | ------ | ---- |
| Disgusted faces named (15)         | 7      | 9    |
| Plain faces called disgusted (208) | 5      | 6    |
| Angry, sad, scared, surprised      |        | Same |

- The limit was chosen on these same 15 posed photos, so the real gain may be smaller. Phones are not tested.
- Misses were named scared (2), angry (1), sad (1) or nothing (2).
- Teach my face saves the new score. Faces taught before stay valid.

### Crying is not a smile

The owner supplied 16 sad stock photos. llumi called 1 crying face a smile and said "You look happy", because crying
stretches the mouth in the same way. A strong smile is now ignored when sad is at least 0.6 and happy is below 0.2. On our
labelled photos this corrects all 3 crying faces (of 11) that were called smiles, and changes none of the 156 happy or 208 plain ones.

- Of the 16, llumi now names 11 sad, against 10 before. The others are angry (1), scared (1), nothing (2) and no face found (1).
- These are posed and 3 show the same person, so everyday sad faces will do worse. The labelled photos give 47%.
- Closed eyes are announced before any look, so a crying face with shut eyes can still hear "Eyes appear closed."
- 19 plain stock photos went through the same rules: 18 got no look, 1 was called sad and none disgusted.

## Dark glasses

Many blind users wear dark glasses, and llumi had no handling for them. Closed eyes silence every expression, so hidden
eyes that ML Kit guesses are closed would do that all the time. ML Kit itself runs only on phones, so this is not confirmed.

- **Finding them:** both eye areas are compared with the skin of the cheeks and forehead in the crop llumi already makes, so no
  model or download is added. 3 of 5 readings must agree. The owner's 17 photos: 13 found, 1 with no face found, and 3 missed (side
  view, looking over the lenses, a cap shading the skin). None of 34 plain and sad photos and 18 of 916 others were
  flagged. By eye, 12 of those 18 do wear dark glasses, 3 are animals and 3 are mistakes.
- **What llumi then says:** "Dark glasses seen. Reading mouth and head only." once. Eye messages stop, and only smiles and mouth
  movements are named. Looking away becomes "Turn your face to camera."
- **Why mouth only:** dark lenses painted on our labelled photos left smiles as good as before, but not the rest:

| Look (photos)  | Bare eyes | Painted lenses |
| -------------- | --------- | -------------- |
| Happy (156)    | 121       | 126            |
| Sad (30)       | 17        | 1              |
| Angry (13)     | 7         | 3              |
| Scared (6)     | 2         | 1              |
| Surprised (41) | 18        | 13             |

- 4 of the 30 sad faces read as smiles behind painted lenses, because the crying rule needs the sad score.
- Teach my face is not used while dark glasses are on. Light or clear glasses are not detected. Phones are not tested.

## Bundled models on Android

A tester's Android phone said "Detailed facial movements unavailable" and the app crashed. In a release build Android names a
bundled model like `assets_models_facelooks`. fast-tflite 3.0.1 passes that to `URL()`, which throws, so no face, posture or
object model ever loaded from the APK. Development builds load models from the computer, which hid this.

- `scripts/configure-face-detector.cjs` now patches the loader to map the resource straight from the APK. Mapping also avoids
  copying up to 61 MB through the Java heap.
- Every Android build is now opened on an emulator. It visits all 4 camera modes, switches quickly, flips the camera and
  records. It fails on a crash or a model that does not load. The tester's APK failed there with "Live object check paused",
  and the fixed one passed.
- The emulator translates ARM code and breaks `Math.random`, so no page opens there. `scripts/prepare-emulator-apk.sh` makes a
  test copy with its own random numbers. The published APK is not changed.
- The 3 D-FINE files loaded but never ran on Android or iPhone. Google's C libraries stopped with "Input tensor lacks data",
  because the converter had stored the weights where they do not look. `scripts/fix-model-shapes.py` moves them and
  writes fixed tensor sizes.
- The same files gave weaker scores on iPhone and Android whenever XNNPACK was off, which is how the C API runs them. A step
  overwrote numbers that a later step still needed. On 1 photo a cup went from 0.82 to 0.93. Weights are unchanged.
- Both phones now use XNNPACK for models over 16 MB. On 4 ARM server cores a check with the small model fell from 1.6 s to 0.12 s.
- An iPhone tester saw "Live object check paused" for the same reason. The app waited through 2 retries before it used the
  lighter model. A model that never answers is now replaced at once.
- On the iPhone library a check with the small and furniture models took about 0.8 s on a GitHub Mac. A phone now keeps them up
  to 1.5 s, was 1 s, because the lighter model names fewer objects. Real iPhone times are not measured yet.
- An emulator has no face in view, so reading a real face still needs a phone.
- The APK uploads to a draft first, so the testers' download link keeps working during the upload.

## Sides on iPhone

A tester's remote on the far right and pillow on the left were both called "in the centre". He also heard "raise phone" when his
face was cut off at the side. On iPhone, VisionCamera 5.2.3 turns frame points upright before the preview layer converts them,
and that layer expects them as the sensor sees them. So a height became a side, for objects and faces alike.

- `scripts/configure-face-detector.cjs` now patches that conversion. Framing, Background, Lighting and posture all use it.
  Android has its own conversion and is unchanged.
- The Framing order was already right: too close, then a cut side, then a cut top or bottom. It worked on wrong positions.
- "Centre" for an object is now the middle 20% of the screen, was 30%.
- His 3 Framing screenshots confirm the cause: the old conversion gives the exact wrong words he saw, and the patched one gives
  the words he asked for (`iphoneSides.test.ts`). The patched build is not checked on a phone yet.

**Face in frame on every visit.** Opening Framing with a centred face says "Face in frame." with a chime and a buzz each time.
Before, the repeat rule remembered the last visit and could leave a second visit silent. It still says it once per visit.

## Checks that outlast the camera

The Android launch test failed twice on GitHub's emulator, at 2 different points.

- **Background.** One check can take over 10 seconds there. The log shows the camera reporting a serious error and reopening every
  13 seconds. Each restart threw the late answer away, so the app never counted the phone as slow and never moved to a lighter
  model. 2 checks above 5 seconds in a row now move it on, even if the camera restarted in between. One alone does not, since
  locking the phone in the middle of a check looks the same.
- **Lighting.** A gap of 1.5 seconds between pictures said "Lighting guidance is unavailable". It now says it is measuring, and
  says unavailable only after 5 seconds. An old reading is still dropped after 1.5 seconds. That the emulator's gaps caused the
  test failure is likely but not shown by its log.
- **Threads on Android.** The object models always used 4 threads. On the emulator's 2 cores, with ARM code translated, one check
  ran for more than 3 minutes in a third failed run. On a server limited to 2 cores, 4 threads took 0.27 s a check and 2 took 0.16 s.
  Android now uses half the phone's cores, from 1 to 4. A phone with 8 cores still uses 4. iPhone keeps 2.

## Too close, and sides first (build 30)

On build 29 a tester heard "Too close. Move phone back." for a centred selfie at arm's length, and again with half the face off
the left side. The face was 78% of the picture's width in both. The 60% limit and the extra 8% for ears date from when iPhone
mixed up width and height.

- The face box already holds the ears, as the corners in his screenshot show, so it now gets 3% extra on each side.
- "Too close" now needs a face wider than 88% or taller than 80% of the picture.
- A cut side always comes first, as he asked. This replaces the build 23 order. A face too big to fit moves in until it
  is near the middle, and then hears "Too close".
- A wide face keeps 5% (now 8%) of room to each side, so "Face in frame." does not need a perfect centre.
- A test walks faces of every size in from every side. Each ends in frame or too close, never in circles.

## Mostly gone over the top or bottom, and a neutral face (2.3)

A tester sent 2 more Framing screenshots. Half his face was off the right and he heard "Too close. Move phone back." Replayed,
build 29 and older say that and build 30 says "Move phone right", so that one was already fixed. In the other only his hair showed
above the bottom edge and he heard "Move phone right". Build 30 still said that, because a side touching the edge always won.

- A face whose centre is more than 37% of the height from the middle now hears up or down first, as long as its centre is within
  40% of the middle sideways. Otherwise a cut side still comes first. The spoken exit after losing the face follows the same rule.
- A wide face keeps 8% of room to each side, was 5%, so it needs less exact centring.
- A test walks faces of 5 sizes in from every corner. Each ends in frame, never in circles.

**Neutral expression.** A plain face said "No smile detected." It now says "Neutral expression." when the expression models read the
whole face. Without them, or behind dark glasses, it still says "No smile detected."

**Not changed.** He also said narrowed eyes, raised or lowered brows and an open mouth are not named. On 219 unlabelled faces, a limit
of 0.4 in place of today's would name narrowed eyes on 28% (now 5%), raised brows on 14% (now 5%) and lowered brows on 13% (now 7%).
A TV called an oven also stays: a stricter limit would hide real objects.

## One graphics device per input size (2.3, Android)

The Android launch test failed 2 times in a row on this change, and once before on `main`, always with the emulator's "Failed to unbox
VkDeviceMemory". In both logs the app closed one of its Vulkan devices while others were open, opened a new one, and the emulator
died within 7 ms. In a passing run no device closed before the app did. Each camera resizer opens a device, and the large and small
object models each made their own although both take the same input. The old one closed whenever memory was next cleaned up.

`resizers.ts` now keeps 1 resizer per input shape for the whole app, at most 3, and never closes it. The crash is in the emulator, so
this does not show that phones were affected.
