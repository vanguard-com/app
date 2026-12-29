import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Platform } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useFrameOutput, type CameraRef, type Frame } from 'react-native-vision-camera';
import { createFaceDetector, type Face } from 'react-native-vision-camera-face-detector';
import { scheduleOnRN } from 'react-native-worklets';

import { cues } from '@/cues';
import { chooseTarget, previewBox, type Box, type Target } from '@/features/framing/model';
import { posePointToFrame } from '@/features/feedback/pose';
import { cpuModelInput, unitFloats } from '@/features/feedback/cpuResize';
import { sampleLuma, type Point } from '@/features/lighting/sample';
import { analyseLighting, type LightingResult } from '@/features/lighting/model';
import { strings } from '@/i18n';
import {
  LIGHTER_MODEL,
  OBJECT_INPUT_SIZE,
  ObjectTracker,
  SLOW_CHECK_MS,
  QUICK_CHECK_MS,
  backgroundWarnings,
  checkGap,
  containsFace,
  keepFor,
  modelBoxToPreview,
  parseDetections,
  parseDfineDetections,
  position,
  withFurniture,
  type Detection,
  type ObjectModelKind,
  type TrackedObject,
} from './model';
import { ModelSlot } from './modelSlot';
import { loadObjectResources } from './resources';

const WARNING_IDS = ['background.bright', 'background.person', 'background.clutter'];
const RESOLUTION = { width: 640, height: 480 };
const IOS = Platform.OS === 'ios';
const RETRY_MS = 4000,
  MAX_RETRY_MS = 30_000;
type ObjectResources = Awaited<ReturnType<typeof loadObjectResources>>;
// Remembered until the app closes, so each phone is measured once. Small answers quickly on any recent
// phone. Phones that run it fast enough then move up to large, which finds more.
let phoneModel: ObjectModelKind = 'small';
let largeTooHeavy = false;

type FacePacket = Pick<Face, 'bounds' | 'trackingId'>;
export function objectList(objects: TrackedObject[], face: Box | null): string {
  const entries = [
    ...new Set(
      objects
        .filter((o) => o.label !== 'person' || !containsFace(o.box, face))
        // The largest things say most about a place, and only 6 are read out.
        .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)
        .map((o) =>
          strings.background.item(
            (o.label === 'cell phone' || o.label === 'remote') && o.score < 0.9
              ? strings.background.handheld
              : o.label,
            position(o.box),
          ),
        ),
    ),
  ].slice(0, 6);
  if (entries.length) return strings.background.list(entries.join(', '));
  return face && face.width > 0.55 ? strings.background.faceTooClose : strings.background.noObjects;
}

/** One camera analysis output: face framing at 12 Hz, objects and brightness at 1 Hz. */
export function useBackgroundCamera(
  camera: RefObject<CameraRef | null>,
  active: boolean,
  facing: 'front' | 'back',
  size: { width: number; height: number },
  onFaces: (faces: FacePacket[], at: number) => void,
  framing: boolean,
  onLighting?: (result: LightingResult, at: number) => void,
) {
  const [resources, setResources] = useState<ObjectResources | null>(null);
  const [slot] = useState(
    () =>
      new ModelSlot<ObjectResources>((value) => {
        value.model.dispose();
        value.rooms?.dispose();
        value.resizer?.dispose();
      }),
  );
  const [attempt, setAttempt] = useState(0);
  // The loaded model kept failing, so it must be loaded again.
  const broken = useRef(false),
    // A model that has never given an answer on this phone is not worth waiting for.
    answered = useRef(false),
    retries = useRef(0);
  const [wanted, setWanted] = useState<ObjectModelKind>(phoneModel);
  const running = useRef<ObjectModelKind | null>(null);
  const slowChecks = useRef(0),
    quickChecks = useRef(0),
    lastTook = useRef(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [objects, setObjects] = useState<TrackedObject[]>([]);
  const tracker = useRef(new ObjectTracker());
  const selected = useRef<Target | null>(null);
  const latest = useRef({ active, size, onFaces, framing, onLighting, facing });
  useLayoutEffect(() => {
    latest.current = { active, size, onFaces, framing, onLighting, facing };
  });
  const enabled = useSharedValue(false),
    token = useSharedValue(0),
    lastFace = useSharedValue(0),
    lastObject = useSharedValue(0),
    objectGap = useSharedValue(200),
    earlyChecks = useSharedValue(2),
    mapping = useSharedValue<Point[] | null>(null);
  const expected = useRef(0),
    lastPacket = useRef(0),
    lastCue = useRef(new Map<string, number>());
  const consecutiveFailures = useRef(0);
  const invalidate = useCallback(() => ++expected.current, []);
  const analyseScene = active && !framing;
  const model = analyseScene ? resources?.model : undefined,
    rooms = analyseScene ? resources?.rooms : undefined,
    resizer = analyseScene ? resources?.resizer : undefined,
    kind = resources?.kind ?? 'fast';
  const detector = useMemo(
    () =>
      createFaceDetector({
        cameraFacing: facing,
        mirrorMode: 'auto',
        autoMode: true,
        performanceMode: 'fast',
        trackingEnabled: true,
        minFaceSize: 0.08,
      }),
    [facing],
  );
  useEffect(() => {
    // Coming back to this mode reuses the loaded model, unless it stopped working.
    if (!analyseScene || (running.current === wanted && !broken.current)) return;
    let abandoned = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = (retry: boolean) => {
      // Keep checking with the current model while another one loads.
      if (!running.current) setStatus('loading');
      slot
        .take(
          () => loadObjectResources(wanted),
          () => !abandoned,
          (spare) => spare.kind === wanted,
        )
        .then((value) => {
          if (value && !abandoned) {
            // A model that did not load is not tried again until the app reopens.
            if (wanted === 'large' && value.kind !== 'large') largeTooHeavy = true;
            phoneModel = value.kind;
            running.current = value.kind;
            broken.current = answered.current = false;
            slowChecks.current = quickChecks.current = consecutiveFailures.current = 0;
            earlyChecks.set(2);
            setWanted(value.kind);
            setResources(value);
            setStatus('ready');
          }
        })
        .catch(() => {
          if (abandoned) return;
          if (retry) timer = setTimeout(() => load(false), 1500);
          else if (!running.current || broken.current) setStatus('unavailable');
        });
    };
    timer = setTimeout(() => load(true), 0);
    return () => {
      abandoned = true;
      clearTimeout(timer);
    };
  }, [analyseScene, wanted, attempt, slot, earlyChecks]);
  useEffect(() => {
    slot.open();
    return () => slot.close();
  }, [slot]);
  useEffect(() => {
    if (!analyseScene || status !== 'unavailable') return;
    // Try again without asking for a tap, less often each time.
    const hopeless = !answered.current && LIGHTER_MODEL[wanted] !== null;
    const timer = setTimeout(
      () => {
        const lighter = LIGHTER_MODEL[wanted];
        if ((++retries.current > 1 || hopeless) && lighter) {
          if (wanted === 'large') largeTooHeavy = true;
          phoneModel = lighter;
          setWanted(lighter);
        }
        setAttempt((value) => value + 1);
      },
      hopeless ? 0 : Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** retries.current),
    );
    return () => clearTimeout(timer);
  }, [analyseScene, status, wanted, attempt]);
  const receive = useCallback(
    (
      faces: FacePacket[],
      detections: Detection[] | null,
      grid: number[],
      at: number,
      generation: number,
      took: number,
      used: ObjectModelKind,
      picture: { width: number; height: number; flip: boolean } | null,
    ) => {
      if (!latest.current.active || expected.current !== generation) return;
      if (detections !== null) {
        lastTook.current = took;
        // One slow check can be a busy moment. Two in a row mean this phone needs a lighter model.
        slowChecks.current = took > SLOW_CHECK_MS ? slowChecks.current + 1 : 0;
        quickChecks.current = took <= QUICK_CHECK_MS ? quickChecks.current + 1 : 0;
        const lighter = LIGHTER_MODEL[used];
        if (used === phoneModel) {
          if (slowChecks.current >= 2 && lighter) {
            if (used === 'large') largeTooHeavy = true;
            phoneModel = lighter;
            setWanted(lighter);
          } else if (quickChecks.current >= 2 && used === 'small' && !largeTooHeavy)
            setWanted('large');
        }
      }
      if (Date.now() - at > 1500 + took) return;
      if (latest.current.framing) {
        latest.current.onFaces(faces, at);
        return;
      }
      if (detections === null && !grid.length) return;
      const view = camera.current;
      if (!view?.preview) return;
      const targets: Target[] = [];
      for (const face of faces) {
        try {
          const box = previewBox(face.bounds, latest.current.size, (p) =>
            view.convertCameraPointToViewPoint(p),
          );
          if (box) targets.push({ box, id: face.trackingId });
        } catch {
          /* Reconfiguration invalidates maps. */
        }
      }
      selected.current = chooseTarget(targets, selected.current) ?? chooseTarget(targets, null);
      const light = analyseLighting(grid, 16, selected.current?.box ?? null);
      latest.current.onLighting?.(light, at);
      if (detections === null) return;
      // Only a completed object inference may clear a failure or publish an empty list.
      consecutiveFailures.current = retries.current = 0;
      broken.current = false;
      answered.current = true;
      setStatus('ready');
      const mapped: Detection[] = [];
      for (const d of detections) {
        try {
          const box = picture
            ? modelBoxToPreview(d.box, picture, latest.current.size)
            : previewBox(d.box, latest.current.size, (p) => view.convertCameraPointToViewPoint(p));
          if (box) mapped.push({ ...d, box });
        } catch {
          /* Drop invalid maps. */
        }
      }
      // A partly hidden bystander may have a visible face but no full-body detection.
      // Use the same two-sample filter as the object detector, excluding the presenter.
      const presenter = selected.current;
      for (const target of targets) {
        if (!presenter || target === presenter || containsFace(target.box, presenter.box)) continue;
        const covered = mapped.some(
          (d) =>
            d.label === 'person' &&
            !containsFace(d.box, presenter.box) &&
            containsFace(d.box, target.box),
        );
        if (!covered) mapped.push({ label: 'person', box: target.box, score: 0 });
      }
      const next = tracker.current.update(mapped, at, keepFor(took));
      setObjects(next);
      lastPacket.current = at;
      const warnings = backgroundWarnings(
        next,
        selected.current?.box ?? null,
        light.state === 'backlit',
        at,
        checkGap(took) * 1.2,
      );
      if (!warnings.length) cues.clearIds(WARNING_IDS);
      for (const key of warnings)
        if (
          at - (lastCue.current.get(key) ?? -Infinity) >= 10000 &&
          cues.say({
            id: `background.${key}`,
            category: 'background',
            text: strings.background.warnings[
              key === 'bright' && latest.current.facing === 'back' ? 'brightBack' : key
            ],
            maxWaitMs: 1500,
          })
        ) {
          lastCue.current.set(key, at);
          break;
        }
    },
    [camera],
  );
  const failed = useCallback((generation: number, at: number) => {
    const view = latest.current;
    if (!view.active || view.framing || generation !== expected.current || at <= lastPacket.current)
      return;
    // Background inference runs at 1 Hz. Don't interrupt a fresh result for a single dropped frame.
    if (++consecutiveFailures.current >= 3) {
      broken.current = true;
      setStatus('unavailable');
    }
  }, []);
  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      const generation = token.value;
      const now = Date.now();
      const checking = !framing && now - lastObject.value >= objectGap.value;
      try {
        if (!enabled.value || now - lastFace.value < 83) return;
        lastFace.set(now);
        if (checking) lastObject.set(now);
        const faces = detector.detectFaces(frame).map((face) => ({
          bounds: {
            x: face.bounds.x,
            y: face.bounds.y,
            width: face.bounds.width,
            height: face.bounds.height,
          },
          trackingId: face.trackingId,
        }));
        let detections: Detection[] | null = null,
          grid: number[] = [],
          picture: { width: number; height: number; flip: boolean } | null = null,
          took = 0;
        if (checking) {
          if (model) {
            try {
              const size = OBJECT_INPUT_SIZE[kind],
                bytes = size * size * 3 * (kind === 'fast' ? 1 : 4);
              let outputs: ArrayBuffer[] | undefined,
                furniture: Detection[] = [];
              const lookForFurniture = (input: ArrayBuffer) => {
                if (!rooms) return;
                try {
                  furniture = parseDfineDetections(rooms.runSync([input]), true);
                } catch {
                  // The main list still stands without furniture.
                }
              };
              if (resizer) {
                try {
                  const resized = resizer.resize(frame);
                  try {
                    const input = resized.getPixelBuffer();
                    if (input.byteLength === bytes) {
                      outputs = model.runSync([input]);
                      lookForFurniture(input);
                    }
                  } finally {
                    resized.dispose();
                  }
                } catch {
                  // Some phones can create a GPU resizer but cannot read a particular frame.
                }
              }
              if (!outputs) {
                const input = cpuModelInput(frame, size);
                const ready = kind === 'fast' ? input : unitFloats(input);
                outputs = model.runSync([ready]);
                lookForFurniture(ready);
              }
              took = Date.now() - now;
              // The first 2 checks follow each other closely, so the first list comes quickly.
              const early = earlyChecks.value > 0;
              if (early) earlyChecks.set(earlyChecks.value - 1);
              objectGap.set(early ? Math.max(500, took) : checkGap(took));
              const parsed =
                kind === 'fast'
                  ? parseDetections(outputs)
                  : withFurniture(parseDfineDetections(outputs), furniture);
              const turned = frame.orientation === 'left' || frame.orientation === 'right';
              if (IOS)
                // VisionCamera 5.2.3 rotates frame points to upright before the preview layer, which expects them
                // unrotated, so an object's height came out as its left or right.
                picture = {
                  width: turned ? frame.height : frame.width,
                  height: turned ? frame.width : frame.height,
                  // The front preview is a mirror. The picture is not, unless the frame says so.
                  flip: (facing === 'front') !== frame.isMirrored,
                };
              detections = IOS
                ? parsed
                : parsed.map((d) => {
                    const b = d.box;
                    const corners = [
                      { x: b.x, y: b.y },
                      { x: b.x + b.width, y: b.y },
                      { x: b.x, y: b.y + b.height },
                      { x: b.x + b.width, y: b.y + b.height },
                    ].map((p) =>
                      frame.convertFramePointToCameraPoint(
                        posePointToFrame(
                          p,
                          frame.width,
                          frame.height,
                          frame.orientation,
                          frame.isMirrored,
                          size,
                        ),
                      ),
                    );
                    const xs = corners.map((p) => p.x),
                      ys = corners.map((p) => p.y),
                      x = Math.min(...xs),
                      y = Math.min(...ys);
                    return {
                      ...d,
                      box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
                    };
                  });
            } catch {
              scheduleOnRN(failed, generation, now);
            }
          }
          try {
            const points = mapping.value,
              format = frame.pixelFormat;
            if (
              points &&
              frame.isPlanar &&
              (format === 'yuv-420-8-bit-full' || format === 'yuv-420-8-bit-video')
            ) {
              const plane = frame.getPlanes()[0];
              if (plane)
                grid = sampleLuma(
                  new Uint8Array(plane.getPixelBuffer()),
                  plane.width,
                  plane.height,
                  plane.bytesPerRow,
                  frame.convertCameraPointToFramePoint(points[0]),
                  frame.convertCameraPointToFramePoint(points[1]),
                  frame.convertCameraPointToFramePoint(points[2]),
                  16,
                  format === 'yuv-420-8-bit-video',
                );
            }
          } catch {
            // A stale light-meter transform must not discard a valid object reading.
            grid = [];
          }
        }
        scheduleOnRN(receive, faces, detections, grid, now, generation, took, kind, picture);
      } catch {
        if (checking && model) scheduleOnRN(failed, generation, now);
      } finally {
        frame.dispose();
      }
    },
    [
      framing,
      token,
      enabled,
      lastFace,
      lastObject,
      detector,
      model,
      rooms,
      resizer,
      kind,
      objectGap,
      earlyChecks,
      mapping,
      facing,
      receive,
      failed,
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
    const generation = invalidate();
    token.set(generation);
    enabled.set(active);
    lastFace.set(0);
    lastObject.set(0);
    objectGap.set(200);
    earlyChecks.set(2);
    slowChecks.current = quickChecks.current = 0;
    lastTook.current = 0;
    tracker.current = new ObjectTracker();
    selected.current = null;
    lastPacket.current = 0;
    consecutiveFailures.current = 0;
    lastCue.current.clear();
    mapping.set(null);
    const reset = setTimeout(() => setObjects([]), 0);
    cues.clearCategory('background');
    if (!active) return () => clearTimeout(reset);
    const update = () => {
      if (framing) return;
      try {
        const view = camera.current;
        if (view?.preview && size.width > 0 && size.height > 0)
          mapping.set([
            view.convertViewPointToCameraPoint({ x: 0, y: 0 }),
            view.convertViewPointToCameraPoint({ x: size.width, y: 0 }),
            view.convertViewPointToCameraPoint({ x: 0, y: size.height }),
          ]);
      } catch {
        mapping.set(null);
      }
      if (
        lastPacket.current !== 0 &&
        Date.now() - lastPacket.current > keepFor(lastTook.current) + lastTook.current
      ) {
        lastPacket.current = 0;
        setObjects([]);
        selected.current = null;
        cues.clearIds(WARNING_IDS);
      }
    };
    update();
    const timer = setInterval(update, 500);
    return () => {
      clearTimeout(reset);
      clearInterval(timer);
      invalidate();
      enabled.set(false);
      mapping.set(null);
      cues.clearCategory('background');
    };
  }, [
    active,
    framing,
    facing,
    size.width,
    size.height,
    camera,
    token,
    enabled,
    lastFace,
    lastObject,
    objectGap,
    earlyChecks,
    mapping,
    invalidate,
  ]);
  const summary = useCallback(
    () =>
      lastPacket.current === 0 ||
      Date.now() - lastPacket.current > keepFor(lastTook.current) + lastTook.current
        ? status === 'unavailable'
          ? strings.background.unavailable
          : strings.background.waiting
        : objectList(
            tracker.current.current(lastPacket.current),
            // On the back camera the person in shot is someone else, so name them too.
            facing === 'back' ? null : (selected.current?.box ?? null),
          ),
    [status, facing],
  );
  const speakStatus = useCallback(() => {
    cues.say({ id: 'background.list', category: 'background', text: summary(), force: true });
  }, [summary]);
  /** For debug details: which model runs and how long its last check took. */
  const speed = useCallback(() => ({ kind: running.current, took: lastTook.current }), []);
  return { output, objects, status, summary, speakStatus, speed };
}
