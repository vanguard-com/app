# Plan a shot in Lumi

From Camera, choose **Tools → Shot and settings → Plan my shot**. Try **Describe my shot**, wait for the vibration, then say one of these examples.

- “A wide shot with room on the right for captions” puts your face in the left third.
- “A close-up in the centre” keeps your face near the centre.
- “Me on the right” leaves distance flexible.
- “Reset” returns to the original safe zone with flexible distance.

Lumi recognises English position and distance phrases. It does not interpret a whole script. Speech needs local English recognition and microphone access. Lumi does not retain the description. **Face position** and **Distance** work without speech. Double tap an adjustable control with a screen reader to cycle through its options. **Use this shot** confirms the choice and opens Framing mode. Back discards the draft. The choice lasts for the current session.

## Reading the results

- **Time fully in frame** estimates how often the entire tracked face rectangle was inside the visible preview.
- **Average face area visible** appears for partial crops. Lumi estimates the visible fraction of the rectangle while it can detect the face.
- **Time matching shot** also checks the requested position, distance and safe margins. For example, a centred face can be fully visible but miss a left-third request.
- **Time without a face detection** includes periods when the tracker lost the subject. A clip with no detections gets a message instead of a zero score.
- **Time well lit** uses only valid face lighting readings. If no reading is available, try Lighting mode with your face in view.

The time percentages use the checked duration displayed on Review. Detector stalls are excluded. Preview cropping and missed detections can affect estimates. Lumi does not reanalyse the saved video for framing.

## Device checks before release

1. Check front and rear cameras in portrait and landscape. Compare the requested third with the saved clip, especially on mirrored cameras. Check that zoom stays fixed while recording.
2. Try permissions denied, no English speech model, app backgrounding and cancelling dictation. Confirm no unintended recording and no late suggestion after leaving.
3. Try all five tutorial examples before granting access. Replay Subject setup with and without VoiceOver or TalkBack. Check large type on a small screen.
4. Record a short clip while a cue is playing. Confirm the saved audio contains the speaker and no Lumi prompt with the default vibration setting. Try a cropped face and a clip with no visible face.
