# Models

- TFLite models (object detection, pose, facial movements) are bundled here from Phase 2 / 4 on, with their licence
  and source listed in `docs/DECISIONS.md`.
- GGUF vision language models (SmolVLM2, Gemma 3n) are never bundled or committed. They download at
  runtime into the app's documents folder (`*.gguf` is git ignored).

MoveNet SinglePose Lightning is bundled as `movenet-lightning.tflite` (2.9 MB, Apache 2.0). The JSON metadata records the official Google/Kaggle source and SHA-256. Licence text is in `LICENSE-MoveNet.txt`. Refresh the exact model with `node scripts/install-pose-model.cjs`; checksum changes require release review. See `docs/PHASE_4.md`.

## MediaPipe Face Landmarker

Feedback uses the two unmodified TFLite files listed in `mediapipe.json` (3,508,902 bytes combined). Download the pinned Google task from the recorded source, verify its SHA-256, extract the two named files from its ZIP container and verify the individual checksums. See `LICENSE-MediaPipe.txt`. The landmark subset in `faceLandmarker.ts` is adapted from the MediaPipe Authors' blendshape graph linked in the manifest.

ML Kit supplies eye and nose positions for an aligned 256-pixel crop. The existing TFLite runtime runs the 478-point mesh and then the 52-score blendshape model locally. Lumi describes a subset of visible movements. Estimates depend on face angle, occlusion and lighting. Framing continues to use its own tracking path.

## D-FINE large and medium

Background uses `dfine-l.tflite` (61 MB, Apache 2.0) first and `dfine-m.tflite` (41 MB) on slower phones. `dfine-l.json` and `dfine-m.json` record the official checkpoints, SHA-256 values and tensor contracts. `scripts/convert-object-model.py` converts them. Licence text is in `LICENSE-DFINE.txt`. These are modified copies: converted to TensorFlow Lite with 8-bit convolutions.

## EfficientDet-Lite2

The slowest phones use the unmodified `efficientdet-lite2.tflite` (7.2 MB, Apache 2.0) for nearby objects. `efficientdet-lite2.json` records the official TensorFlow source, SHA-256 and tensor contract. Licence text is in `LICENSE-EfficientDet.txt`. Restore the exact model with `node scripts/install-object-model.cjs`. `docs/DECISIONS.md` lists its measured accuracy against the model it replaced.
