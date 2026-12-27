import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { useFrameOutput, type CameraRef, type Frame } from 'react-native-vision-camera';
import { createFaceDetector } from 'react-native-vision-camera-face-detector';
import { scheduleOnRN } from 'react-native-worklets';

import { cues } from '@/cues';
import { chooseTarget, previewBox, type Box, type Target } from '@/features/framing/model';
import { strings } from '@/i18n';
import { useSession } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';

import { FEEDBACK } from './config';
import {
  analysePosture,
  bothEyesClosed,
  oneEyeClosed,
  FeedbackTracker,
  observeFace,
  type FaceSample,
  type FeedbackObservation,
  type Keypoint,
} from './model';
import { cpuModelInput } from './cpuResize';
import { parsePose, posePointToFrame } from './pose';
import { loadPoseResources } from './poseResources';
import { loadExpressionModels, type ExpressionModels } from './expressionResources';
import { faceCrop, measureMovements, type Movements } from './faceLandmarker';
import { MovementTracker } from './movements';
import { FeedbackStats } from './stats';

interface FacePacket extends FaceSample {
  bounds: Box;
  id?: number;
  movements?: Movements;
}
const UNKNOWN: FeedbackObservation = { eyeContact: null, smiling: null, posture: 'unknown' };
const RESOLUTION = { width: 640, height: 480 };

export function useFeedbackCamera(
  camera: RefObject<CameraRef | null>,
  active: boolean,
  facing: 'front' | 'back',
  size: { width: number; height: number },
) {
  const settings = useSettings((s) => s.feedback);
  const master = useSettings((s) => s.liveFeedback);
  const verbosity = useSettings((s) => s.verbosity);
  const enabled = active && master;
  const expressionsEnabled = enabled && settings.expression;
  const [models, setModels] = useState<ExpressionModels | null>(null);
  const [limited, setLimited] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const movement = useRef(new MovementTracker());
  const idle = useSession((s) => s.recordingPhase === 'idle');
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setModels(null);
      setLimited(false);
      if (!expressionsEnabled) return;
      loadExpressionModels()
        .then((pair) => {
          if (cancelled) {
            pair.mesh.dispose();
            pair.blends.dispose();
            pair.looks.dispose();
          } else setModels(pair);
        })
        .catch(() => {
          if (!cancelled) setLimited(true);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [expressionsEnabled]);
  const mesh = expressionsEnabled && !limited ? models?.mesh : undefined;
  const blends = expressionsEnabled && !limited ? models?.blends : undefined;
  const looks = expressionsEnabled && !limited ? models?.looks : undefined;
  const canCalibrate = !!mesh && !!blends && idle;
  const calibrate = useCallback(() => {
    if (
      !canCalibrate ||
      movement.current.calibrating ||
      useSession.getState().recordingPhase !== 'idle'
    )
      return;
    movement.current.begin(Date.now());
    setCalibrating(true);
    cues.clearCategory('feedback');
    cues.say({
      id: 'feedback.calibrate',
      category: 'system',
      text: strings.feedback.relax,
      force: true,
    });
  }, [canCalibrate]);
  useEffect(() => {
    if (!calibrating) return;
    const timer = setTimeout(
      () => {
        if (!movement.current.calibrating) return;
        movement.current.cancel();
        setCalibrating(false);
        if (canCalibrate)
          cues.say({
            id: 'feedback.calibration.failed',
            category: 'system',
            text: strings.feedback.retryCalibration,
            force: true,
          });
      },
      canCalibrate ? 10000 : 0,
    );
    return () => clearTimeout(timer);
  }, [canCalibrate, calibrating]);
  useEffect(() => {
    if (expressionsEnabled && limited)
      cues.say({
        id: 'feedback.basic',
        category: 'feedback',
        text: strings.feedback.basic,
        maxWaitMs: 6500,
      });
  }, [expressionsEnabled, limited]);
  const [observation, setObservation] = useState(UNKNOWN);
  const [poseStatus, setPoseStatus] = useState<'off' | 'loading' | 'ready' | 'unavailable'>('off');
  const [resources, setResources] = useState<Awaited<ReturnType<typeof loadPoseResources>> | null>(
    null,
  );
  const latest = useRef({ enabled, settings, verbosity, size, facing });
  useLayoutEffect(() => {
    latest.current = { enabled, settings, verbosity, size, facing };
  });
  const tracker = useRef(new FeedbackTracker());
  const stats = useRef(new FeedbackStats());
  const lastRequests = useRef(new Map<string, number>());
  const currentCue = useRef<string | null>(null);
  const target = useRef<Target | null>(null);
  const lastSeen = useRef(0);
  const lastAt = useRef(0);
  const available = useSharedValue(false);
  const token = useSharedValue(0);
  const lastFrame = useSharedValue(0);
  const poseBroken = useSharedValue(false);
  const expected = useRef(0);
  const poseReady = useRef(false);
  useLayoutEffect(() => {
    poseReady.current = poseStatus === 'ready';
  });
  const invalidate = useCallback(() => ++expected.current, []);
  const detector = useMemo(
    () =>
      createFaceDetector({
        cameraFacing: facing,
        mirrorMode: 'auto',
        autoMode: true,
        performanceMode: 'fast',
        trackingEnabled: true,
        minFaceSize: 0.08,
        runLandmarks: true,
        runClassifications: true,
      }),
    [facing],
  );

  useEffect(() => {
    let abandoned = false;
    const timer = setTimeout(() => {
      setResources(null);
      setPoseStatus(enabled && settings.posture ? 'loading' : 'off');
      if (enabled && settings.posture)
        loadPoseResources()
          .then((value) => {
            if (abandoned) {
              value.resizer?.dispose();
              value.model.dispose();
              return;
            }
            setResources(value);
            setPoseStatus('ready');
          })
          .catch(() => {
            if (!abandoned) setPoseStatus('unavailable');
          });
    }, 0);
    return () => {
      abandoned = true;
      clearTimeout(timer);
    };
  }, [enabled, settings.posture]);
  // Native HybridObjects are retained by the installed worklet until it is replaced.
  const model = enabled && settings.posture ? resources?.model : undefined;
  const resizer = enabled && settings.posture ? resources?.resizer : undefined;

  useEffect(() => {
    poseBroken.set(false);
  }, [resources, poseBroken]);
  const expressionsFailed = useCallback((generation: number) => {
    if (
      expected.current === generation &&
      latest.current.enabled &&
      latest.current.settings.expression
    )
      setLimited(true);
  }, []);
  const poseFailed = useCallback((generation: number) => {
    if (expected.current === generation && latest.current.enabled) setPoseStatus('unavailable');
  }, []);
  const receive = useCallback(
    (
      faces: FacePacket[],
      points: Keypoint[],
      nose: { x: number; y: number } | null,
      at: number,
      generation: number,
    ) => {
      const current = latest.current;
      if (!current.enabled || expected.current !== generation || Date.now() - at > FEEDBACK.staleMs)
        return;
      const view = camera.current;
      if (!view?.preview) return;
      const targets: Target[] = [];
      for (const face of faces) {
        try {
          const box = previewBox(face.bounds, current.size, (p) =>
            view.convertCameraPointToViewPoint(p),
          );
          if (box) targets.push({ box, id: face.id });
        } catch {
          /* A rotated/reconfigured preview may briefly invalidate its converter. */
        }
      }
      const selected = chooseTarget(targets, target.current);
      let face: FacePacket | null = null;
      if (selected) {
        const index = targets.indexOf(selected);
        // Keep packets paired even when a malformed box was rejected.
        face =
          faces.find((f) => f.id !== undefined && f.id === selected.id) ??
          (faces.length === targets.length ? faces[index] : null);
        target.current = selected;
        lastSeen.current = at;
      } else if (at - lastSeen.current >= 1000) target.current = null;
      let posture: FeedbackObservation['posture'] = 'unknown';
      if (selected && nose && current.settings.posture) {
        try {
          const p = view.convertCameraPointToViewPoint(nose);
          const x = p.x / current.size.width,
            y = p.y / current.size.height,
            b = selected.box;
          if (
            x >= b.x - 0.05 &&
            x <= b.x + b.width + 0.05 &&
            y >= b.y - 0.05 &&
            y <= b.y + b.height + 0.05
          )
            posture = analysePosture(points);
        } catch {
          posture = 'unknown';
        }
      }
      // Without the pose model, the face's roll still tells a tilted head apart.
      if (
        posture === 'unknown' &&
        !poseReady.current &&
        face &&
        current.settings.posture &&
        Number.isFinite(face.roll) &&
        Math.abs(face.roll) > FEEDBACK.headTiltDegrees
      )
        posture = 'tilted';
      const next: FeedbackObservation = {
        ...observeFace(face),
        posture,
        oneEyeClosed: current.settings.expression ? oneEyeClosed(face) : undefined,
        eyesClosed: current.settings.expression ? bothEyesClosed(face) : undefined,
      };
      if (!current.settings.eyeContact) next.eyeContact = null;
      if (!current.settings.expression) next.smiling = null;
      const measuring = movement.current.calibrating;
      next.movement = movement.current.update(
        current.settings.expression && !next.oneEyeClosed && !next.eyesClosed
          ? face?.movements
          : undefined,
        selected?.id,
        at,
        next.smiling,
      );
      if (next.movement === 'smile' || next.movement === 'laugh') next.smiling = true;
      if (measuring && !movement.current.calibrating) {
        setCalibrating(false);
        if (useSession.getState().recordingPhase === 'idle')
          cues.say({
            id: 'feedback.calibrated',
            category: 'system',
            text: strings.feedback.calibrated,
            force: true,
          });
      }
      setObservation((previous) =>
        previous.eyeContact === next.eyeContact &&
        previous.smiling === next.smiling &&
        previous.movement === next.movement &&
        previous.eyesClosed === next.eyesClosed &&
        previous.oneEyeClosed === next.oneEyeClosed &&
        previous.posture === next.posture
          ? previous
          : next,
      );
      lastAt.current = at;
      if (useSession.getState().recordingPhase === 'recording') stats.current.sample(next, at);
      if (measuring) {
        tracker.current.reset();
        return;
      }
      const requests = tracker.current.update(
        next,
        at,
        selected?.id ?? (selected ? 'tracked' : null),
        current.settings,
        current.verbosity === 'detailed',
      );
      for (const key of lastRequests.current.keys())
        if (!requests.includes(key as (typeof requests)[number])) lastRequests.current.delete(key);
      if (
        currentCue.current &&
        !requests.includes(currentCue.current as (typeof requests)[number])
      ) {
        cues.clearIds(['feedback.' + currentCue.current]);
        currentCue.current = null;
      }
      // Give independent, sustained problems a turn without replacing the queue on every frame.
      const cue = requests.find(
        (key) => at - (lastRequests.current.get(key) ?? -Infinity) >= 10_000,
      );
      if (
        cue &&
        cues.say({
          id: `feedback.${cue}`,
          category: 'feedback',
          text: strings.feedback[current.facing === 'back' ? 'backCues' : 'cues'][cue],
          maxWaitMs: 4000,
        })
      ) {
        lastRequests.current.set(cue, at);
        currentCue.current = cue;
      }
    },
    [camera],
  );
  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      const generation = token.value;
      try {
        const now = Date.now();
        if (!available.value || now - lastFrame.value < FEEDBACK.intervalMs) return;
        lastFrame.set(now);
        const detected = detector.detectFaces(frame);
        const faces: FacePacket[] = detected.map((face) => ({
          bounds: {
            x: face.bounds.x,
            y: face.bounds.y,
            width: face.bounds.width,
            height: face.bounds.height,
          },
          id: face.trackingId,
          yaw: face.yawAngle,
          pitch: face.pitchAngle,
          roll: face.rollAngle,
          leftOpen: face.leftEyeOpenProbability,
          rightOpen: face.rightEyeOpenProbability,
          smile: face.smilingProbability ?? null,
          eyesVisible: !!face.landmarks?.LEFT_EYE && !!face.landmarks?.RIGHT_EYE,
        }));
        // Read the largest face. Its movements stay in its own packet, so they are only described
        // when it is also the tracked face, never for someone behind it.
        let main = 0;
        for (let i = 1; i < faces.length; i++)
          if (
            faces[i].bounds.width * faces[i].bounds.height >
            faces[main].bounds.width * faces[main].bounds.height
          )
            main = i;
        if (
          mesh &&
          blends &&
          looks &&
          faces.length > 0 &&
          Math.abs(faces[main].yaw) <= FEEDBACK.maxExpressionAngle &&
          Math.abs(faces[main].pitch) <= FEEDBACK.maxExpressionAngle
        ) {
          const landmarks = detected[main].landmarks;
          if (landmarks?.LEFT_EYE && landmarks.RIGHT_EYE && landmarks.NOSE_BASE) {
            try {
              const crop = faceCrop(
                frame,
                landmarks.LEFT_EYE,
                landmarks.RIGHT_EYE,
                landmarks.NOSE_BASE,
              );
              if (crop) {
                try {
                  faces[main].movements =
                    measureMovements(crop, { mesh, blends, looks }) ?? undefined;
                } catch {
                  scheduleOnRN(expressionsFailed, generation);
                }
              }
            } catch {
              /* Frames can become invalid during a camera change. Keep basic cues. */
            }
          }
        }
        let points: Keypoint[] = [];
        let nose: { x: number; y: number } | null = null;
        if (model && !poseBroken.value) {
          try {
            let output: ArrayBuffer;
            if (resizer) {
              const resized = resizer.resize(frame);
              try {
                output = model.runSync([resized.getPixelBuffer()])[0];
              } finally {
                resized.dispose();
              }
            } else output = model.runSync([cpuModelInput(frame, 192)])[0];
            points = parsePose(new Float32Array(output));
            if (points[0] && points[0].score >= FEEDBACK.keypointConfidence)
              nose = frame.convertFramePointToCameraPoint(
                posePointToFrame(
                  points[0],
                  frame.width,
                  frame.height,
                  frame.orientation,
                  frame.isMirrored,
                ),
              );
          } catch {
            poseBroken.set(true);
            scheduleOnRN(poseFailed, generation);
          }
        }
        scheduleOnRN(receive, faces, points, nose, now, generation);
      } catch {
        scheduleOnRN(receive, [], [], null, Date.now(), generation);
      } finally {
        frame.dispose();
      }
    },
    [
      token,
      available,
      lastFrame,
      detector,
      model,
      resizer,
      receive,
      poseBroken,
      poseFailed,
      mesh,
      blends,
      looks,
      expressionsFailed,
    ],
  );
  const output = useFrameOutput({
    targetResolution: RESOLUTION,
    pixelFormat: 'yuv',
    enablePreviewSizedOutputBuffers: true,
    dropFramesWhileBusy: true,
    onFrame,
  });
  useEffect(() => {
    token.set(invalidate());
    available.set(enabled);
    tracker.current.reset();
    movement.current.reset();
    lastRequests.current.clear();
    currentCue.current = null;
    target.current = null;
    const reset = setTimeout(() => {
      setObservation(UNKNOWN);
      setCalibrating(false);
    }, 0);
    cues.clearCategory('feedback');
    if (!enabled)
      return () => {
        clearTimeout(reset);
        invalidate();
        available.set(false);
      };
    const timer = setInterval(() => {
      if (Date.now() - lastAt.current > FEEDBACK.staleMs) {
        tracker.current.reset();
        setObservation(UNKNOWN);
      }
    }, 500);
    return () => {
      invalidate();
      available.set(false);
      clearTimeout(reset);
      clearInterval(timer);
      cues.clearCategory('feedback');
    };
  }, [enabled, expressionsEnabled, facing, size.width, size.height, token, available, invalidate]);
  useEffect(() => {
    if (poseStatus === 'unavailable' && enabled)
      cues.say({
        id: 'feedback.poseUnavailable',
        category: 'feedback',
        text: strings.feedback.poseUnavailable,
        silentUntilChange: true,
      });
  }, [poseStatus, enabled]);
  const beginStats = useCallback(() => {
    stats.current = new FeedbackStats();
  }, []);
  const finishStats = useCallback(() => stats.current.finish(Date.now()), []);
  return {
    output,
    observation,
    poseStatus,
    beginStats,
    finishStats,
    canCalibrate,
    calibrating,
    calibrate,
    limited: expressionsEnabled && limited,
  };
}
