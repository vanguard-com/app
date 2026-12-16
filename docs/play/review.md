# Android review worksheet

Use this with the exact signed Play bundle and the live console. This worksheet records evidence and open questions. No form submission or rating is implied.

## Build evidence

The production Android profile compiles the generic ARM64 and ARMv8.2 dot-product variants of llama.rn from source. Compiling all CPU variants exceeded the free EAS build duration. The loader falls back to the generic library on other ARM64 devices. Check that both libraries and their JNI counterparts are present, then test optional scene descriptions and latency on a physical phone. Some devices may run more slowly without specialized variants.

[Source 6dd8abd](https://github.com/vanguard-com/app/commit/6dd8abdb1cf991ec6db93c44ea6a5e51295ba8f5) · [Android build](https://github.com/vanguard-com/app/actions/runs/49509932628) · [CI](https://github.com/vanguard-com/app/actions/runs/49509932496)

The GitHub AAB has package `com.vanguard.lumi`, version 1.0.0, code 1, minimum API 29 and target API 36. Bundletool 1.18.3 validated its structure and reported PAGE_ALIGNMENT_16K. All 51 ARM64 libraries passed ELF segment alignment checks and matched the APK. The APK library offsets were also 16 KB aligned. Recheck on a physical phone and on a 16 KB device.

**Never upload that GitHub bundle.** Its signer is Android Debug. Compare the production EAS upload certificate with the Play upload key before any replacement. Check the actual version code assigned by EAS, which uses remote numbering. Preserve the existing application, signing credentials and iOS configuration.

The tested artifact blocks broad image, video, audio and external storage reads, advertising ID, overlay and media location access. Camera and microphone support filming. The light scan uses low-rate orientation sensors. Expo Sensors adds ACTIVITY_RECOGNITION for physical activity by default. Lumi excludes that permission and skips the Android activity prompt because the scan needs no step or activity data. Verify the scan and its cancellation on a phone. Older Android versions may see a write permission capped at API 32 for saving. The merged test manifest also declared READ_PHONE_STATE with no direct Lumi request found. This branch removes that permission and raises the release check to [API 36](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en). Verify the final merged manifest again after compilation.

## Data safety decisions

Start with **Yes** for data collection. See the [full worksheet](../STORE_PRIVACY.md), [Google's form definitions](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) and [ML Kit disclosures](https://developers.google.com/ml-kit/android-data-disclosure).

| Flow                                                            | Form treatment and evidence                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ML Kit Face Detection 16.1.7                                    | Device or other IDs, app interactions, diagnostics and performance metrics for analytics. Bundled detection uses per-installation identifiers, device and app information, timing, sizes, events and error codes. Treat as required with no global opt-out. Google documents HTTPS and no onward third-party transfer for the listed data. Verify the applicable service-provider treatment for the transfer to Google itself. |
| Live voice commands                                             | Optional voice or sound recordings for app functionality. The Android recognizer can use a network service when local recognition is unavailable. The provider controls retention. Do not promise ephemeral handling or universal encryption without evidence. Saved-video pace recognition requires on-device support.                                                                                                        |
| Optional scene downloads                                        | [Hugging Face](https://huggingface.co/privacy) receives request data including IP and requested file. Its retention depends on service, security and legal needs. Review the applicable identifier and location categories against actual vendor usage. The app does not request GPS.                                                                                                                                          |
| Camera, light scan, saved clips, posture and voice measurements | Local processing. A user can share a saved clip via the system chooser. Evaluate that deliberate handoff separately under the user-initiated transfer exception. OS gallery sync is controlled by the user.                                                                                                                                                                                                                    |

There is no Lumi account to delete. Uninstalling removes local app data subject to backups. Gallery copies and vendor records are separate. Verify the provider-specific handling before attesting to sharing, deletion or encryption for the whole app.

## Access and content

No account, paywall, ads, financial services, news feed, government affiliation, health advice, social network or public posting inside Lumi. Head direction, lighting, posture and voice estimates support video production. They are not medical assessments. Complete the live IARC questionnaire for a camera utility and confirm intended age groups. The Apple rating does not determine the Play rating.

[Google's AI content policy](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) requires safeguards and in-app reporting for covered generation. Lumi has no chatbot or open prompt field. An optional local model produces up to three sentences about a camera image using a fixed instruction. The instruction tells the model to ignore instructions in images. The code does not establish a comprehensive safety filter or in-app reporting flow. Confirm scope for the image captioning feature before review. If covered, add content safeguards and a developer reporting path inside Lumi, disclose that path and test it before submitting. An email link alone would take users out of the app.

Use [closed testing](testing.md) first. [Managed publishing](https://support.google.com/googleplay/android-developer/answer/9859654?hl=en) is unavailable for the first publication. Enable it once eligible and confirm that production changes can be held before sending them for review. Keep the manual public launch under the owner's control.

## Check the production bundle

Use Python 3, JDK 17 or newer and a [bundletool release](https://github.com/google/bundletool/releases). Set `PLAY_UPLOAD_SHA256` to the **upload key certificate** fingerprint in Play Console. For the first upload, when Play has no upload certificate yet, use the public SHA-256 fingerprint in the production profile of `eas credentials -p android`. Compare it with Play after registration. The Google-managed app signing key is separate. Keep the bundle and all signing material outside the repository.

```sh
python3 scripts/check-android-release.py --play-aab "$AAB_PATH" \
  --bundletool "$BUNDLETOOL_JAR" --upload-sha256 "$PLAY_UPLOAD_SHA256" \
  --version-code "$EAS_ANDROID_VERSION_CODE"
```

Use the version code from the selected EAS build. The script checks each signed entry against the expected certificate, rejects Android Debug signers and runs bundletool validation. It checks the embedded manifest, version, permission exclusions, 16 KB packaging configuration and ARM64 load segments. Also review Play's device compatibility and test on a physical phone. The script does not connect to Play or register an upload key.
