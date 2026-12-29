import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { createStore } from 'zustand';
import type { CameraRef } from 'react-native-vision-camera';
import { createFaceDetectorOutput, type Face } from 'react-native-vision-camera-face-detector';

import { cues } from '@/cues';
import { GUIDE_TONES } from '@/cues/guideTones';
import { strings } from '@/i18n';
import { useSession, type CameraFacing } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';

import {
  AutoZoom,
  FramingTracker,
  LOST_MS,
  previewBox,
  type Box,
  type Framing,
  type Target,
} from './model';

const t = strings.framing;
const guidanceText = (value: Framing, facing: CameraFacing) =>
  value.state !== 'searching'
    ? t.states[value.state]
    : value.lastSeen
      ? t.lastSeen[value.lastSeen]
      : value.looking
        ? t.looking
        : facing === 'back'
          ? t.searchingBack
          : t.states.searching;

export function useFraming(
  camera: RefObject<CameraRef | null>,
  facing: CameraFacing,
  active: boolean,
  size: { width: number; height: number },
  externalFrames = false,
  onObservation?: (box: Box | null, at: number) => void,
) {
  const composition = useSession((s) => s.composition);
  const safeZone = useSettings((s) => s.safeZone);
  const reverse = useSettings((s) => facing === 'front' && s.reverseSelfieCues);
  const autoLens = useSettings((s) => s.autoLens);
  const debug = useSettings((s) => s.debugOverlay);
  const [result, setResult] = useState<Framing>(() => new FramingTracker(Date.now()).result);
  const [fps, setFps] = useState(0);
  const tracker = useRef(new FramingTracker(0));
  const zoom = useRef(new AutoZoom());
  const live = useRef({
    active,
    size,
    composition,
    safeZone,
    autoLens,
    reverse,
    facing,
    onObservation,
    debug,
  });
  useLayoutEffect(() => {
    live.current = {
      active,
      size,
      composition,
      safeZone,
      autoLens,
      reverse,
      facing,
      onObservation,
      debug,
    };
  });
  const correctionSince = useRef(0);
  const lastTone = useRef(-Infinity);
  const metrics = useRef({ start: 0, count: 0 });
  const latest = useRef(result);
  // What the screen shows and speech says. Tones and zoom follow `latest` instead.
  const shown = useRef(result);
  /** When the detector first failed, or null while it works. */
  const failedAt = useRef<number | null>(null);
  // The face outline moves on its own, without redrawing the camera screen.
  const [boxes] = useState(() => createStore<{ box: Box | null }>(() => ({ box: null })));
  const lastBox = useRef(-Infinity);
  const lastDisplay = useRef(-Infinity);

  const publish = useCallback(
    (next: Framing) => {
      latest.current = next;
      const now = Date.now();
      // Guidance settles for a moment after each change. A face is still there, so keep the last
      // message instead of flashing "Face not found".
      if (next.state === 'searching' && tracker.current.hasFace(now)) return;
      if (next.box === null || now - lastBox.current >= 100) {
        lastBox.current = now;
        if (boxes.getState().box !== next.box) boxes.setState({ box: next.box });
      }
      const previous = shown.current;
      if (next.state !== previous.state) {
        correctionSince.current = now;
        lastTone.current = -Infinity;
      }
      // All frames still drive tones, zoom and recording statistics; React only needs visible
      // state changes, with bounding-box drawing capped at 4 Hz when debug is enabled.
      if (
        next.state !== previous.state ||
        next.status !== previous.status ||
        next.lastSeen !== previous.lastSeen ||
        next.looking !== previous.looking ||
        (live.current.debug && now - lastDisplay.current >= 250)
      ) {
        lastDisplay.current = now;
        shown.current = next;
        setResult(next);
      }
    },
    [boxes],
  );

  const onFaces = (faces: Pick<Face, 'bounds' | 'trackingId'>[], capturedAt?: number) => {
    const current = live.current;
    const view = camera.current;
    const now = Date.now();
    if (!current.active || !view?.preview) return;
    try {
      const targets: Target[] = [];
      for (const face of faces) {
        const box = previewBox(face.bounds, current.size, (p) =>
          view.convertCameraPointToViewPoint(p),
        );
        if (box) targets.push({ box, id: face.trackingId });
      }
      failedAt.current = null;
      // mirrorMode=auto already gives a mirrored front preview. In that user-facing view,
      // moving the phone right moves the subject left, just as with the rear preview.
      // Only reverse for an explicit device-specific correction in settings.
      const next = tracker.current.update(
        targets,
        now,
        current.reverse,
        current.safeZone,
        current.composition,
      );
      current.onObservation?.(tracker.current.observation, capturedAt ?? now);
      publish(next);
      metrics.current.count++;
      if (now - metrics.current.start >= 1000) {
        if (current.debug) setFps((metrics.current.count * 1000) / (now - metrics.current.start));
        metrics.current = { start: now, count: 0 };
      }
      const controller = view.controller;
      if (controller) {
        const nextZoom = zoom.current.update(
          next,
          now,
          controller.zoom,
          { min: controller.minZoom, max: controller.maxZoom },
          current.autoLens,
          useSession.getState().recordingPhase === 'idle',
        );
        if (nextZoom !== null) {
          const widening = nextZoom < controller.zoom;
          // Stay on the same device. Virtual devices may switch physical lenses automatically.
          view.startZoomAnimation(nextZoom, 0.5);
          cues.say({
            id: widening ? 'framing.zoomOut' : 'framing.zoomIn',
            category: 'framing',
            text: widening ? t.widening : t.zooming,
            maxWaitMs: 800,
          });
        }
      }
    } catch (error) {
      // Mapping can briefly fail while rotating/reconfiguring; the watchdog invalidates stale results.
      console.warn('Framing update failed', error);
    }
  };

  const onFacesRef = useRef(onFaces);
  useLayoutEffect(() => {
    onFacesRef.current = onFaces;
  });
  // The upstream hook recreates its output whenever its options object changes. Create once per
  // facing instead, so UI updates cannot constantly reconfigure the recording pipeline.
  /* eslint-disable react-hooks/refs -- The native factory retains these callbacks for later frames; it does not invoke them during render. */
  const output = useMemo(
    () =>
      externalFrames
        ? null
        : createFaceDetectorOutput({
            cameraFacing: facing,
            mirrorMode: 'auto',
            autoMode: true,
            performanceMode: 'fast',
            trackingEnabled: true,
            minFaceSize: 0.08,
            runLandmarks: false,
            runContours: false,
            runClassifications: false,
            outputResolution: 'preview',
            onFacesDetected: (faces) => {
              if (live.current.facing === facing) onFacesRef.current(faces);
            },
            onError: (error) => {
              if (!live.current.active) return;
              console.warn('Face detection failed', error);
              failedAt.current ??= Date.now();
            },
          }),
    [facing, externalFrames],
  );
  /* eslint-enable react-hooks/refs */

  useEffect(() => {
    // On the back camera, brief glimpses of a face made 2 messages cut each other off. Keep 1.
    tracker.current = new FramingTracker(Date.now(), facing === 'front');
    zoom.current = new AutoZoom();
    failedAt.current = null;
    metrics.current = { start: Date.now(), count: 0 };
    const resetId = setTimeout(() => {
      setFps(0);
      publish(tracker.current.result);
    }, 0);
    cues.clearCategory('framing');
    if (!active) return () => clearTimeout(resetId);
    const id = setInterval(() => {
      const now = Date.now();
      // One bad frame is not worth a message.
      if (failedAt.current !== null && now - failedAt.current >= LOST_MS)
        publish({
          ...tracker.current.tick(now),
          state: 'unavailable',
          status: 'adjust',
          box: null,
        });
      else {
        const next = tracker.current.tick(now);
        if (next !== latest.current) publish(next);
      }
      const current = latest.current;
      if (
        current.state === 'searching' ||
        current.state === 'unavailable' ||
        current.state === 'good'
      )
        return;
      if (
        (useSettings.getState().cueType === 'tone' || now - correctionSince.current >= 4000) &&
        now - lastTone.current >= current.intervalMs &&
        cues.guideTone(
          GUIDE_TONES[
            current.state === 'back' || current.state === 'closer' ? 'distance' : current.state
          ],
        )
      )
        lastTone.current = now;
    }, 100);
    return () => {
      clearTimeout(resetId);
      clearInterval(id);
      cues.clearCategory('framing');
    };
  }, [active, facing, size.width, size.height, composition, safeZone, reverse, publish]);

  // Opening Framing with a centred face says "Face in frame." every time, as Lighting does.
  useEffect(() => {
    if (active) cues.startVisit('framing');
  }, [active, facing]);

  useEffect(() => {
    if (!active) return;
    // Drop queued and speaking corrections as soon as the requested movement changes.
    cues.clearCategory('framing');
    // Delay initial searching cue; normal detector warm-up should be quiet.
    const send = () => {
      const current = shown.current;
      if (current.looking) return;
      // Never repeat a direction without a face to prove it.
      if (latest.current.state !== current.state) return;
      cues.say({
        id: `framing.${current.state}.${current.lastSeen ?? current.status}.${facing}`,
        category: 'framing',
        text: guidanceText(current, facing),
        earcon: current.state === 'good' ? 'chime' : undefined,
        haptic:
          current.state === 'good' ? 'single' : current.status === 'problem' ? 'double' : undefined,
        // The back camera often films a place with nobody in it. Say so once, then stay quiet.
        silentUntilChange:
          current.state === 'good' || (facing === 'back' && current.state === 'searching'),
        maxWaitMs: 900,
      });
    };
    const id = setTimeout(send, result.state === 'searching' && !result.lastSeen ? 1000 : 0);
    // Refresh dropped requests; the engine still enforces its ten-second repeat rule.
    const refresh = setInterval(send, 1000);
    return () => {
      clearTimeout(id);
      clearInterval(refresh);
    };
  }, [active, facing, result.state, result.status, result.lastSeen]);

  const receiveFaces = useCallback(
    (faces: Pick<Face, 'bounds' | 'trackingId'>[], at?: number) => onFacesRef.current(faces, at),
    [],
  );
  return { output, result, boxes, fps, statusText: guidanceText(result, facing), receiveFaces };
}
