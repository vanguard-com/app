# Models

- TFLite models (object detection, pose, facial movements) are bundled here from Phase 2 / 4 on, with their licence
  and source listed in `docs/DECISIONS.md`.
- GGUF vision language models are never committed (`*.gguf` is git ignored). Each build fetches LFM2.5-VL and checks its
  SHA-256. Its licence is in `LICENSE-LFM2.5.txt`. Gemma 3n downloads at runtime when someone asks for it.

MoveNet SinglePose Lightning is bundled as `movenet-lightning.tflite` (2.9 MB, Apache 2.0). The JSON metadata records the official Google/Kaggle source and SHA-256. Licence text is in `LICENSE-MoveNet.txt`. Refresh the exact model with `node scripts/install-pose-model.cjs`; checksum changes require release review. See `docs/PHASE_4.md`.

## MediaPipe Face Landmarker

Feedback uses the two unmodified TFLite files listed in `mediapipe.json` (3,508,902 bytes combined). Download the pinned Google task from the recorded source, verify its SHA-256, extract the two named files from its ZIP container and verify the individual checksums. See `LICENSE-MediaPipe.txt`. The landmark subset in `faceLandmarker.ts` is adapted from the MediaPipe Authors' blendshape graph linked in the manifest.

ML Kit supplies eye and nose positions for an aligned 256-pixel crop. The existing TFLite runtime runs the 478-point mesh and then the 52-score blendshape model locally. Lumi describes a subset of visible movements. Estimates depend on face angle, occlusion and lighting. Framing continues to use its own tracking path.

## Face looks

`face-looks.tflite` (93 KB, MIT) is the unmodified model from the `fer` Python package, version 25.10.3. It scores a 64-pixel grey face for angry, disgusted, scared, happy, sad, surprised or plain. `face-looks.json` records its source and SHA-256. Licence text is in `LICENSE-FER.txt`. It was trained on the public FER2013 photo set, whose photos were collected from the web.

## Sad and scared faces

`face-emotions.tflite` (16 MB) is `enet_b0_8_best_vgaf` from EmotiEffLib, converted to TensorFlow Lite with unchanged weights. llumi uses its sad and scared scores, and combines both face models for surprised and disgusted. The code is Apache 2.0 (`LICENSE-EmotiEffLib.txt`). The authors state no terms for the weights, which were trained on AffectNet, a photo set for non-commercial research and education only. llumi is non-commercial and its owner is asking the authors for permission. **Remove this model if they refuse, or before llumi earns money.** `face-emotions.json` records the source and checksums.

## D-FINE large and small

`dfine-rooms.tflite` (28 MB, Apache 2.0) is the small model with 365 types. Background uses 15 of them for furniture and decor. See `docs/DECISIONS.md`.

Background uses `dfine-l.tflite` (61 MB, Apache 2.0) on phones that run it in under a second. Every phone starts with `dfine-s.tflite` (28 MB), which answers sooner. `dfine-l.json` and `dfine-s.json` record the official checkpoints, SHA-256 values and tensor contracts. `scripts/convert-object-model.py` converts them. Licence text is in `LICENSE-DFINE.txt`. These are modified copies: converted to TensorFlow Lite with 8-bit convolutions, then rewritten by `scripts/fix-model-shapes.py`.

## EfficientDet-Lite2

The slowest phones use the unmodified `efficientdet-lite2.tflite` (7.2 MB, Apache 2.0) for nearby objects. `efficientdet-lite2.json` records the official TensorFlow source, SHA-256 and tensor contract. Licence text is in `LICENSE-EfficientDet.txt`. Restore the exact model with `node scripts/install-object-model.cjs`. `docs/DECISIONS.md` lists its measured accuracy against the model it replaced.
