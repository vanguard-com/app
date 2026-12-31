# llumi 2.3 privacy policy

Last updated: 31 December 2026

Contact: projectvanguard.sg@gmail.com

Project Vanguard makes llumi, a camera for blind and low-vision creators. This policy covers versions 2.0 to 2.3,
including services supplied by Apple, Google and Hugging Face.

## Camera, recordings and local analysis

Framing, lighting, posture, object detection and optional scene descriptions run on your device.
llumi does not send camera images, videos, face landmarks or scene prompts to an AI server.

### Face data

llumi uses face position, head angle and eye and mouth measurements to help you stay
in frame and look toward the lens. In Feedback mode, MediaPipe can describe visible
movements of your eyes, brows and mouth. Two more models on your phone compare your whole face
with common looks, and llumi can say how your face may look to a viewer: angry, sad, surprised,
scared or disgusted. This describes appearance on camera. It does not measure how you feel. These estimates can be wrong. The app does not identify people, detect
your emotional state, build identity profiles or use face data for advertising.

Face analysis runs on your device. Face crops, landmark coordinates and movement scores
are processed in memory and are not written to the recording history.

Teach my face is optional. It saves 61 movement and look scores (59 in version 2.1) for your relaxed face and for each
expression you teach. It saves no picture and no face shape, and llumi does not use the scores to
recognise you. They stay in llumi's settings on your phone, and in any phone backup you control, until you teach again, choose Forget my
face in Settings, or delete the app. llumi does not send face measurements or taught expressions to Project Vanguard, Google or other third parties.

To let you review your take, llumi can save summary statistics on your device, including
the percentage of measured time you appeared to smile or look toward the camera. History
keeps up to 20 entries. New entries replace the oldest summaries. Retake removes the
current summary. Removing a summary from history does not automatically erase a video
file. Deleting the app removes the local history, subject to any backups you control.

### Video and audio

Videos can show faces and include voices. They stay in llumi's app storage until removed.
llumi adds a video to Photos when you choose Save. You can turn on automatic saving in Settings.
It is off by default. Saving uses add-only access.
If llumi closes before you save, it reopens your last unsaved video.
You can share a recording without Photos access. Retake removes the current video from
llumi and leaves any saved Photos copy in place. Sharing and device backups are described below.

Video only saves a silent clip. With microphone recording, speech from the phone speaker,
including VoiceOver or TalkBack, can be picked up by the microphone. Use earphones to
reduce this risk.

Optional saved-video Voice analysis reads the local recording and extracts temporary audio.
Loudness and pitch measurements run locally. Pace uses on-device file recognition only; if it
cannot run locally, pace is unavailable. Temporary audio is deleted after completion,
cancellation or failure. Transcripts and raw audio samples are not kept as statistics.

## Google ML Kit diagnostics

llumi currently includes Google ML Kit Face Detection. Google states that images and detection
results are processed on device and are not sent to Google. The SDK can nevertheless contact
Google for service maintenance and send technical diagnostics and usage metrics, including:

- Device model, operating system, app identifier and version.
- A per-installation SDK identifier.
- Detection latency, API configuration, input/output sizes, feature events and error codes.

Google uses these metrics to diagnose, maintain and improve its APIs and detect misuse or
abuse. This SDK activity is separate from camera analysis; offline analysis does not imply
that the SDK never uses the network. llumi does not add advertising or an app analytics service.

See [Google's ML Kit terms and privacy information](https://developers.google.com/ml-kit/terms),
its [Android disclosures](https://developers.google.com/ml-kit/android-data-disclosure),
its [iOS disclosures](https://developers.google.com/ml-kit/ios-data-disclosure), and
[Google's Privacy Policy](https://policies.google.com/privacy).

## Live spoken commands

llumi uses the device's system speech recognizer. It requests on-device recognition when
supported. Otherwise live command audio may go to Apple or the Android speech provider
(commonly Google), which returns text. The provider controls its processing and retention;
llumi cannot promise that processing is ephemeral. llumi uses recognized command text locally
and does not save it.

Listening pauses during playback, sharing and saved-recording analysis, and during filming
by default. You can use buttons instead of spoken commands and turn off speech/microphone
access in phone settings. Without microphone access, videos have no sound.

- [Apple Privacy Policy](https://www.apple.com/legal/privacy/)
- [Apple Ask Siri, Dictation & Privacy](https://www.apple.com/legal/privacy/data/en/ask-siri-dictation/)
- [Google Privacy Policy](https://policies.google.com/privacy)

Saved-video analysis does not use this server fallback.

## Optional model downloads

Scene descriptions run on your phone. From version 2.2 the Standard model is part of llumi and
needs no download. On Android llumi makes one copy of it in its own storage. The Detailed model is
optional. llumi explains its size, about 3.91 GB, its licence and requirements, and asks before
downloading it. Versions 2.0 and 2.1 ask before downloading the Standard model too, about 546 MB.
Downloads use Wi-Fi by default; mobile data is an optional setting. You can cancel and delete models.

Downloads contact Hugging Face and its delivery providers over HTTPS. Those providers receive
ordinary request information such as your IP address, requested filename and network/device
headers. Their [privacy policy](https://huggingface.co/privacy) describes logging and retention.
llumi does not send images, videos, audio or scene prompts with model download requests.
No Hugging Face account is needed in llumi.

## Information kept on your phone

- Preferences, tutorial completion and access-review choices.
- Expression scores you chose to save with Teach my face.
- Aggregated statistics for the latest 20 recordings, such as duration and measured framing,
  lighting and delivery. No frames, landmarks, transcripts or raw measurements are retained
  in these statistics.
- Recordings in llumi and any copies you save to Photos.
- Optional downloaded models, verified against pinned checksums.
- Up to 20 results from the hidden scene benchmark, including generated descriptions,
  timing, model revision and device/OS information. Clear results deletes these records.
  Benchmark photo-picker copies are temporary; gallery originals are unchanged.

Light scan uses luminance and motion readings in memory. It does not save or upload scan
headings or light grids. Tutorial actions are not recorded as analytics events.

Android automatic app backup is disabled. iOS excludes downloaded models from backup; other
app documents and settings may be included in Apple backups depending on your system settings.
Photos may also sync through iCloud Photos, Google Photos or another service you configure.
These system services are controlled by you and their providers.

Deleting llumi removes its local app data, subject to any OS backups you control. It does not
delete copies in Photos, backups, or apps to which you shared a video. SDK/provider data is
handled under the respective provider policies; contact them for their deletion options.

## Sharing and external links

Share opens the system share sheet. Only the app you select receives the local video; it may
upload or publish it under its own privacy policy. llumi does not perform a direct upload and
cannot confirm whether that app published your video. Saving to Photos can also cause a
system photo-cloud sync if you have enabled one.

Opening privacy, licence or support links opens another app/browser. Its provider may receive
ordinary network information. If you email support, the address and information you choose to
send are available to the support team and its email provider. Do not send sensitive recordings
unless you intend to share them.

## Accounts, advertising and children

llumi has no user accounts, advertising, purchases or advertising tracking. There is no developer
server receiving your recordings. The third-party processing described above still applies.
llumi is a general camera utility; it does not offer a child profile or a social network.

## Changes and contact

Updates to this policy will appear at its published address with a revised date. For privacy,
accessibility or support questions, email projectvanguard.sg@gmail.com.
