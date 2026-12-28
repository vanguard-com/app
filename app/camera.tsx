import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { useStore, type StoreApi } from 'zustand';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, VisionCamera, useCameraDevice, type CameraRef } from 'react-native-vision-camera';

import { useBackgroundCamera } from '@/features/background/useBackgroundCamera';
import { useSceneDescription } from '@/features/background/useSceneDescription';
import { useModels, refreshModels, deleteModel, isBundled } from '@/features/background/models';
import { applyAudioSession } from '@/audio/audioSession';
import { Glass, Icon, StatusBorder, usePressMotion, type IconName } from '@/components';
import { cues } from '@/cues';
import { useSpokenObservation } from '@/cues/useSpokenObservation';
import { useFeedbackCamera } from '@/features/feedback/useFeedbackCamera';
import { useFraming } from '@/features/framing/useFraming';
import { useSettledMode } from '@/features/framing/useSettledMode';
import { useLighting } from '@/features/lighting/useLighting';
import { useLightScan } from '@/features/lighting/useLightScan';
import {
  ensureCameraPermission,
  ensureMicrophonePermission,
  ensureSpeechPermission,
  hasMicrophonePermission,
  hasSpeechPermission,
} from '@/features/permissions/permissions';
import { useRecorder } from '@/features/recording/useRecorder';
import { RecordingStats } from '@/features/recording/stats';
import type { Box } from '@/features/framing/model';
import type { LightingResult } from '@/features/lighting/model';
import type { VoiceCommand } from '@/features/voice/commands';
import { useVoiceCommands } from '@/features/voice/useVoiceCommands';
import { useAppActive } from '@/hooks/useAppActive';
import { useHardwareButton } from '@/hooks/useHardwareButton';
import { strings } from '@/i18n';
import { GUIDANCE_MODES, useSession, type GuidanceMode } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';
import { FloorLight, Viewfinder } from '@/components/Sapphire';
import { captureType, captureFont, sapphire, useSolidControls, useTheme } from '@/theme';
import { useScreenAnnouncement, useScreenReaderEnabled } from '@/utils/accessibility';
import { formatClock, splitDuration } from '@/utils/time';

import { isHardwareButtonSupported } from '../modules/lumi-hardware-buttons';

const t = strings.camera;
const GLASS_RADIUS = 32;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const MODE_ICONS: Record<keyof typeof t.modes, IconName> = {
  framing: 'scan-outline',
  lighting: 'sunny-outline',
  feedback: 'pulse-outline',
  background: 'image-outline',
};

export default function CameraScreen() {
  const { colors, typography, spacing, layout } = useTheme('dark');
  const solid = useSolidControls();
  const outline = solid ? colors.textPrimary : sapphire.cameraEdge;
  const surface = solid ? sapphire.backplate : 'transparent';
  const glass = solid ? null : <Glass radius={GLASS_RADIUS} />;
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const isFocused = useIsFocused();
  const appActive = useAppActive();

  const [toolsOpen, setToolsOpen] = useState(false);
  const mode = useSession((s) => s.mode);
  const setMode = useSession((s) => s.setMode);
  // What the camera is set up for. Nothing analyses until it matches the chosen mode.
  const settledMode = useSettledMode(mode);
  const liveMode = settledMode === mode ? mode : null;
  const facing = useSession((s) => s.facing);
  const device = useCameraDevice(
    facing,
    facing === 'back' ? { physicalDevices: ['wide-angle', 'ultra-wide-angle'] } : undefined,
  );
  const otherDevice = useCameraDevice(facing === 'front' ? 'back' : 'front');
  const cameraRef = useRef<CameraRef>(null);
  const initializedDevice = useRef<string | null>(null);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const setFacing = useSession((s) => s.setFacing);
  const subject = useSession((s) => s.subject);
  const phase = useSession((s) => s.recordingPhase);
  const startedAt = useSession((s) => s.recordingStartedAt);
  const liveFeedback = useSettings((s) => s.liveFeedback);
  const voiceWhileRecording = useSettings((s) => s.voiceCommandsWhileRecording);
  const elapsedInterval = useSettings((s) => s.elapsedTimeInterval);
  const permissionsReviewed = useSettings((s) => s.permissionsReviewed);

  const [cameraAllowed, setCameraAllowed] = useState(
    () => VisionCamera.cameraPermissionStatus === 'authorized',
  );
  const [micAllowed, setMicAllowed] = useState(hasMicrophonePermission);
  const [speechAllowed, setSpeechAllowed] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [recordFocused, setRecordFocused] = useState(false);
  const [recordPressed, setRecordPressed] = useState(false);
  const recordMotion = usePressMotion(phase !== 'starting' && phase !== 'stopping');
  const isRecording = phase === 'recording';
  const screenReader = useScreenReaderEnabled(true);
  const videoOnly = useSettings((s) => s.recordingCues === 'videoOnly');
  const audioPrompt = useRef<AbortController | null>(null);
  const switching = useRef(false);
  const switchFailed = useRef(false);
  const volumeButton = isHardwareButtonSupported();
  const debugOverlay = useSettings((s) => s.debugOverlay);
  const screenLive = isFocused && appActive;
  useEffect(
    () => () => {
      audioPrompt.current?.abort();
      audioPrompt.current = null;
    },
    [screenLive],
  );
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const retried = useRef(false);
  const [stalled, setStalled] = useState(false);
  const retryCamera = useCallback(() => {
    if (useSession.getState().recordingPhase !== 'idle') return;
    initializedDevice.current = null;
    setStalled(false);
    setAttempt(++generation.current);
  }, []);
  useEffect(() => {
    if (!screenLive || !cameraAllowed || cameraReady || phase !== 'idle' || stalled) return;
    const timeout = setTimeout(() => {
      if (useSession.getState().recordingPhase !== 'idle') return;
      if (!retried.current && device?.id) {
        retried.current = true;
        retryCamera();
      } else {
        setStalled(true);
        cues.say({ id: 'sys.cameraRetry', category: 'system', text: t.retry });
      }
    }, 8000);
    return () => clearTimeout(timeout);
  }, [screenLive, cameraAllowed, cameraReady, phase, stalled, attempt, device?.id, retryCamera]);
  const recordingStats = useRef(new RecordingStats());
  const observeFraming = useCallback((box: Box | null, at: number) => {
    if (useSession.getState().recordingPhase === 'recording')
      recordingStats.current.sampleFraming(box, at);
  }, []);
  const observeLighting = useCallback((result: LightingResult, at: number) => {
    if (useSession.getState().recordingPhase === 'recording')
      recordingStats.current.sampleLighting(result, at);
  }, []);
  const framing = useFraming(
    cameraRef,
    facing,
    screenLive && cameraAllowed && cameraReady && subject.kind === 'face' && liveMode === 'framing',
    previewSize,
    true,
    observeFraming,
  );
  const background = useBackgroundCamera(
    cameraRef,
    screenLive &&
      cameraAllowed &&
      cameraReady &&
      (liveMode === 'framing' || liveMode === 'background'),
    facing,
    previewSize,
    framing.receiveFaces,
    mode === 'framing',
    observeLighting,
  );
  const scene = useSceneDescription(
    cameraRef,
    screenLive && cameraAllowed && cameraReady && phase === 'idle',
    background.summary,
  );
  const speakBackground = background.speakStatus;
  const lightingActive = screenLive && cameraAllowed && cameraReady && liveMode === 'lighting';
  const scan = useLightScan(lightingActive, phase === 'idle');
  const lighting = useLighting(
    cameraRef,
    lightingActive,
    previewSize,
    facing,
    scan.sample,
    !scan.running,
    observeLighting,
  );
  const feedback = useFeedbackCamera(
    cameraRef,
    screenLive && cameraAllowed && cameraReady && liveMode === 'feedback',
    facing,
    previewSize,
  );
  const feedbackWanted = useRef(false);
  const scanRequested = useRef(false);
  const startScan = scan.start;
  const cancelScan = scan.cancel;
  const speakLightingStatus = lighting.speakStatus;
  useEffect(() => {
    if (!screenLive || phase !== 'idle' || mode !== 'lighting') scanRequested.current = false;
  }, [screenLive, phase, mode]);
  useEffect(() => {
    if (mode === 'lighting' && lightingActive && scanRequested.current) {
      scanRequested.current = false;
      void startScan();
    }
  }, [mode, lightingActive, startScan]);
  const beginScan = useCallback(() => {
    if (!screenLive || !cameraReady || phase !== 'idle') {
      cues.say({
        id: 'lighting.scan.busy',
        category: 'system',
        text: strings.lighting.scanIdleOnly,
        force: true,
      });
      return;
    }
    if (mode === 'lighting') void startScan();
    else {
      scanRequested.current = true;
      setMode('lighting');
    }
  }, [screenLive, cameraReady, phase, mode, startScan, setMode]);
  const lightingText =
    scan.result.phase === 'scanning'
      ? strings.lighting.scanning(scan.result.progress)
      : scan.result.phase === 'guiding'
        ? strings.lighting.scanTurn(
            scan.result.turn < 0 ? 'left' : 'right',
            Math.round(Math.abs(scan.result.turn)),
          )
        : strings.lighting.describe(lighting.result.state, facing);
  const guidanceText =
    mode === 'background'
      ? background.summary()
      : mode === 'lighting'
        ? lightingText
        : mode === 'feedback'
          ? !liveFeedback
            ? strings.feedback.off
            : feedback.teaching
              ? feedback.teaching
              : strings.feedback.status(feedback.observation, facing) +
                (feedback.limited ? ' ' + strings.feedback.basic : '')
          : framing.statusText;
  // Speak stable results automatically. Tap the preview for immediate status.
  const previewActive =
    screenLive && cameraAllowed && cameraReady && phase === 'idle' && !scene.busy;
  useSpokenObservation(
    'background',
    previewActive && mode === 'background' && guidanceText !== strings.background.waiting
      ? guidanceText
      : null,
  );
  useSpokenObservation(
    'feedback',
    previewActive && mode === 'feedback' && liveFeedback && !feedback.teaching
      ? strings.feedback.expression(feedback.observation, facing)
      : null,
  );
  const guidanceStatus =
    mode === 'background'
      ? 'adjust'
      : mode === 'lighting'
        ? lighting.result.state === 'good' && !scan.running
          ? 'good'
          : 'adjust'
        : mode === 'feedback'
          ? 'adjust'
          : framing.result.status;

  useEffect(() => {
    setMode('framing');
    void refreshModels();
  }, [setMode]);

  useScreenAnnouncement(t.screenAnnouncement, phase === 'idle');
  const elapsed = useElapsed(startedAt);

  // Leaving the screen during an explanation must not open a late permission dialog.
  const permissionRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!isFocused || !appActive || phase !== 'idle') return;
    const controller = new AbortController();
    permissionRequest.current = controller;
    const signal = controller.signal;
    void (async () => {
      try {
        if (permissionsReviewed) {
          const speech = await hasSpeechPermission();
          if (signal.aborted) return;
          setCameraAllowed(VisionCamera.cameraPermissionStatus === 'authorized');
          setMicAllowed(hasMicrophonePermission());
          setSpeechAllowed(speech);
          return;
        }
        const camera = await ensureCameraPermission(signal);
        if (signal.aborted) return;
        setCameraAllowed(camera);
        const mic = await ensureMicrophonePermission(signal);
        if (signal.aborted) return;
        setMicAllowed(mic);
        if (mic) {
          const speech = await ensureSpeechPermission(signal);
          if (!signal.aborted) setSpeechAllowed(speech);
        }
      } catch {
        if (!signal.aborted)
          cues.say({
            id: 'perm.camera.failed',
            category: 'system',
            text: strings.permissions.failed,
            force: true,
          });
      }
    })();
    return () => {
      controller.abort();
      if (permissionRequest.current === controller) permissionRequest.current = null;
    };
  }, [isFocused, appActive, permissionsReviewed, phase]);

  // Pick up permissions changed in the phone's settings while Lumi was in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setCameraAllowed(VisionCamera.cameraPermissionStatus === 'authorized');
      setMicAllowed(hasMicrophonePermission());
      hasSpeechPermission().then(setSpeechAllowed);
    });
    return () => sub.remove();
  }, []);

  const recorder = useRecorder(
    micAllowed,
    {
      onStarted: (hasAudio) => {
        const { composition, recordingStartedAt } = useSession.getState();
        recordingStats.current = new RecordingStats(
          composition,
          useSettings.getState().safeZone,
          recordingStartedAt ?? Date.now(),
        );
        feedback.beginStats();
        feedbackWanted.current =
          useSession.getState().mode === 'feedback' && useSettings.getState().liveFeedback;
        cues.clear('guidance');
        cues.say({
          id: `sys.rec.start.${Date.now()}`,
          category: 'system',
          text: [
            t.recordingStarted,
            !hasAudio && t.micOff,
            useSession.getState().mode === 'framing' &&
              useSettings.getState().cueType !== 'tone' &&
              framing.statusText,
          ]
            .filter(Boolean)
            .join('. '),
          earcon: 'start',
          haptic: 'single',
        });
      },
      onCaptured: (info) => ({
        ...info,
        recordingSummary: recordingStats.current.finish(
          (useSession.getState().recordingStartedAt ?? Date.now() - info.durationMs) +
            info.durationMs,
        ),
        ...(feedbackWanted.current ? { feedbackSummary: feedback.finishStats() } : {}),
      }),
      onCancelled: () => {
        cues.say({
          id: 'sys.rec.cancelled',
          category: 'system',
          text: t.recordingCancelled,
          force: true,
          earcon: 'stop',
          haptic: 'single',
        });
      },
      onFinished: () => {
        cues.say({
          id: `sys.rec.stop.${Date.now()}`,
          category: 'system',
          text: switchFailed.current ? t.flipFailed : t.recordingStopped,
          earcon: 'stop',
          haptic: 'single',
        });
        router.push('/review');
      },
      onError: (error) => {
        console.warn('Recording error', error);
        cues.say({
          id: `sys.rec.error.${Date.now()}`,
          category: 'system',
          text: t.recordFailed,
          earcon: 'error',
          haptic: 'double',
        });
      },
    },
    screenLive,
  );

  // Do not remount the camera on a failed mid-take switch. Finalise the same file.
  useEffect(() => {
    if (!isRecording || cameraReady || !switching.current) return;
    const timeout = setTimeout(() => {
      if (!switching.current || useSession.getState().recordingPhase !== 'recording') return;
      switchFailed.current = true;
      switching.current = false;
      void recorder.stop();
    }, 6000);
    return () => clearTimeout(timeout);
  }, [cameraReady, isRecording, recorder]);
  const toggleRecording = useCallback(
    (touched = false) => {
      const current = useSession.getState().recordingPhase;
      if (current === 'recording') {
        void recorder.stop();
      } else if (current === 'starting') {
        // A held volume button repeats, so only a touch may cancel.
        if (touched) recorder.cancelStart();
      } else if (current === 'idle') {
        if (!cameraReady) {
          cues.say({
            id: 'sys.notReady',
            category: 'system',
            text: t.status.notReady,
            force: true,
          });
          return;
        }
        if (audioPrompt.current) return;
        switching.current = false;
        switchFailed.current = false;
        cameraRef.current?.cancelZoomAnimation();
        permissionRequest.current?.abort();
        scene.cancel();
        setToolsOpen(false);
        if (!micAllowed || videoOnly || !screenReader) {
          void recorder.start(videoOnly);
          return;
        }
        // The OS reader can speak independently of Lumi. Never silently discard a user's voice.
        const prompt = new AbortController();
        audioPrompt.current = prompt;
        const decide = (silent?: boolean) => {
          if (prompt.signal.aborted || audioPrompt.current !== prompt) return;
          audioPrompt.current = null;
          if (silent !== undefined) void recorder.start(silent);
        };
        const choice = t.audioChoice;
        cues.clear();
        Alert.alert(
          choice.title,
          choice.message,
          [
            { text: choice.cancel, style: 'cancel', onPress: () => decide() },
            { text: choice.silent, onPress: () => decide(true) },
            { text: choice.microphone, onPress: () => decide(false) },
          ],
          { cancelable: true, userInterfaceStyle: 'dark', onDismiss: () => decide() },
        );
      }
    },
    [cameraReady, recorder, scene, micAllowed, videoOnly, screenReader],
  );

  const flip = useCallback(() => {
    const current = useSession.getState().recordingPhase;
    if (
      !otherDevice ||
      switching.current ||
      audioPrompt.current ||
      (current !== 'idle' && (current !== 'recording' || !cameraReady))
    )
      return;
    switching.current = current === 'recording';
    scanRequested.current = false;
    if (scan.running) scan.cancel();
    if (scene.busy) scene.cancel();
    const next = useSession.getState().facing === 'front' ? 'back' : 'front';
    setCameraReady(false);
    retried.current = false;
    setStalled(false);
    setFacing(next);
    cues.say({ id: `sys.facing.${next}`, category: 'system', text: t.facing[next], force: true });
  }, [setFacing, scan, scene, otherDevice, cameraReady]);

  // Say the new mode out loud: a changed button label alone is easy to miss with TalkBack.
  // Choosing Feedback means the user wants feedback, so it switches live feedback on.
  const chooseMode = (next: GuidanceMode) => {
    if (phase !== 'idle') return;
    if (next === mode && (next !== 'feedback' || liveFeedback)) {
      speakStatus();
      return;
    }
    if (scene.busy) scene.cancel();
    if (scan.running) scan.cancel();
    if (next === 'feedback' && !useSettings.getState().liveFeedback)
      useSettings.getState().update({ liveFeedback: true });
    setMode(next);
    cues.clear('guidance');
    cues.say({
      id: 'sys.mode',
      category: 'system',
      text: t.modeChanged(t.modes[next]),
      force: true,
    });
  };

  const speakStatus = () => {
    const text = isRecording
      ? t.status.recording(strings.common.duration(elapsed / 1000))
      : cameraReady
        ? t.status.idle(t.modes[mode], t.facing[facing])
        : t.status.notReady;
    cues.say({
      id: 'sys.status',
      category: 'system',
      text: `${text} ${guidanceText}`,
      force: true,
    });
  };

  const onCommand = useCallback(
    (command: VoiceCommand) => {
      if (audioPrompt.current) return;
      const current = useSession.getState().recordingPhase;
      switch (command.type) {
        case 'whatIsBehindMe':
          if (useSession.getState().mode === 'background') {
            speakBackground();
            return;
          }
          if (current !== 'idle') {
            cues.say({
              id: 'background.busy',
              category: 'system',
              text: strings.background.idleOnly,
              force: true,
            });
            return;
          }
          setMode('background');
          speakBackground();
          return;
        case 'describeBackground':
          if (current !== 'idle') {
            cues.say({
              id: 'background.busy',
              category: 'system',
              text: strings.background.idleOnly,
              force: true,
            });
            return;
          }
          void scene.describe();
          return;
        case 'cancelScene':
          scene.cancel();
          return;
        case 'installDetailedMode':
        case 'useSceneModel':
        case 'deleteSceneModel': {
          if (current !== 'idle') {
            cues.say({
              id: 'background.busy',
              category: 'system',
              text: strings.background.idleOnly,
              force: true,
            });
            return;
          }
          const model = command.type === 'installDetailedMode' ? 'detailed' : command.model;
          if (command.type === 'deleteSceneModel') {
            if (isBundled(model)) {
              cues.say({
                id: 'model.included',
                category: 'system',
                text: strings.background.included,
                force: true,
              });
              return;
            }
            scene.cancel();
            void deleteModel(model)
              .then(() =>
                cues.say({
                  id: 'model.deleted',
                  category: 'system',
                  text: strings.background.deleted,
                  force: true,
                }),
              )
              .catch(() => {});
            return;
          }
          if (command.type === 'useSceneModel' && useModels.getState().installed[model]) {
            useSettings.getState().update({ sceneModel: model });
            cues.say({
              id: 'model.selected',
              category: 'system',
              text: strings.background.modelNames[model],
              force: true,
            });
          } else router.push({ pathname: '/settings/scene-model', params: { model } });
          return;
        }
        case 'startRecording':
          if (current === 'idle') toggleRecording();
          return;
        case 'stopRecording':
          if (current === 'recording') toggleRecording();
          return;
        case 'switchCamera':
          flip();
          return;
        case 'focusOn':
          if (/^(my )?face$/.test(command.subject)) {
            useSession.getState().setSubject({ kind: 'face' });
            cues.say({
              id: 'sys.faceSelected',
              category: 'system',
              text: strings.subject.selected(strings.subject.options.face),
              force: true,
            });
          } else {
            cues.say({
              id: 'sys.faceOnly',
              category: 'system',
              text: strings.subject.faceOnly,
              force: true,
            });
          }
          return;
        case 'feedback':
          if (command.on && current !== 'idle' && useSession.getState().mode !== 'feedback') {
            cues.say({
              id: 'sys.notWhileRecording',
              category: 'system',
              text: t.notWhileRecording,
            });
            return;
          }
          useSettings.getState().update({ liveFeedback: command.on });
          if (command.on) setMode('feedback');
          cues.say({
            id: `feedback.master.${command.on}`,
            category: 'system',
            text: command.on ? strings.feedback.on : strings.feedback.off,
            force: true,
          });
          return;
        case 'checkLighting':
          if (current !== 'idle' && useSession.getState().mode !== 'lighting') {
            cues.say({
              id: 'sys.notWhileRecording',
              category: 'system',
              text: t.notWhileRecording,
            });
            return;
          }
          setMode('lighting');
          speakLightingStatus();
          return;
        case 'cancelLightScan':
          scanRequested.current = false;
          cancelScan();
          return;
        case 'findLight':
          beginScan();
          return;
        case 'help':
          cues.say({
            id: 'sys.help',
            category: 'system',
            text: strings.voice.help.camera,
            force: true,
          });
          return;
        case 'postVideo':
        case 'saveVideo':
        case 'playVideo':
          cues.say({
            id: 'sys.reviewOnly',
            category: 'system',
            text: strings.voice.reviewOnly,
            force: true,
          });
          return;
        default:
          cues.say({ id: 'sys.cameraOnly', category: 'system', text: strings.voice.cameraOnly });
      }
    },
    [
      flip,
      toggleRecording,
      setMode,
      speakLightingStatus,
      beginScan,
      cancelScan,
      speakBackground,
      scene,
    ],
  );

  const outputs = useMemo(
    () => [
      ...recorder.outputs,
      ...(settledMode === 'framing' || settledMode === 'background' ? [background.output] : []),
      ...(settledMode === 'lighting' ? [lighting.output] : []),
      ...(settledMode === 'feedback' ? [feedback.output] : []),
    ],
    [recorder.outputs, background.output, settledMode, lighting.output, feedback.output],
  );
  useHardwareButton(screenLive && (cameraReady || isRecording), () => toggleRecording());
  useVoiceCommands(
    screenLive &&
      micAllowed &&
      speechAllowed &&
      (phase === 'idle' || (voiceWhileRecording && isRecording && recorder.enableAudio)),
    onCommand,
  );

  // Spoken elapsed time while recording (Settings > Camera and recording).
  useEffect(() => {
    if (startedAt === null || elapsedInterval === 0) return;
    let announced = 0;
    const id = setInterval(() => {
      const count = Math.floor((Date.now() - startedAt) / 1000 / elapsedInterval);
      if (count > announced) {
        announced = count;
        cues.say({
          id: `sys.elapsed.${count}`,
          category: 'system',
          text: t.elapsed(strings.common.duration(count * elapsedInterval)),
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [startedAt, elapsedInterval]);

  const edge = {
    top: insets.top + spacing.md,
    bottom: insets.bottom + spacing.md,
    left: insets.left + spacing.md,
    right: insets.right + spacing.md,
  };
  const { minutes, seconds } = splitDuration(elapsed);
  // Change the screen reader action while the microphone is still waiting for quiet.
  const stopAction = phase === 'starting' || isRecording;
  // With the microphone on, TalkBack or VoiceOver can reach only Stop, and Stop never changes
  // its label or state, so the screen reader has nothing new to say into the clip.
  const quietTake = screenReader && recorder.enableAudio && phase !== 'idle';
  const hiddenWhileQuiet = {
    accessibilityElementsHidden: quietTake,
    importantForAccessibility: quietTake ? 'no-hide-descendants' : 'auto',
  } as const;
  const recordBusy = !quietTake && phase === 'stopping';
  const recordHint = [stopAction ? t.record.stopHint : t.record.idleHint]
    .concat(!stopAction && (!micAllowed || videoOnly) ? [t.micOff] : [])
    .concat(volumeButton ? [t.record.volumeHint] : [])
    .join('. ');
  const centreMessage = !cameraAllowed
    ? strings.permissions.camera.screenText
    : !cameraReady
      ? stalled
        ? t.retry
        : t.starting
      : (isRecording ? !recorder.enableAudio : !micAllowed || videoOnly)
        ? t.micOff
        : null;
  const debugText =
    mode === 'lighting'
      ? strings.lighting.debug(lighting.result.overall, lighting.result.face)
      : mode === 'framing'
        ? strings.framing.debug(framing.fps, framing.result.box)
        : mode === 'background'
          ? strings.background.debug(background.speed())
          : t.debugFramingOnly;

  // One layout on every phone: Home and Tools on top, modes and Record along the bottom. Short,
  // wide windows put the modes beside Record so the guidance keeps its space.
  const wide = viewport.width > viewport.height && viewport.height < 560;
  const stripWidth = Math.min(
    460,
    viewport.width - insets.left - insets.right - 16 - (wide ? 230 : 0),
  );
  const pillWidth = Math.min(
    96 * Math.max(1, viewport.fontScale),
    (viewport.width - insets.left - insets.right - 32) / (wide ? 4 : 3),
  );
  const pill = {
    width: pillWidth,
    borderColor: outline,
    backgroundColor: surface,
  };
  // Every button in the bar is always in view, because nobody can find one hidden past the edge.
  // Large text makes 2 rows, and the text stops growing only where it would no longer fit.
  const extraTool = mode !== 'framing' && (mode !== 'feedback' || feedback.canTeach);
  const barButtons = toolsOpen ? (extraTool ? 3 : 2) : 4;
  const barGap = 2;
  const barInside = stripWidth - 8;
  const widest = toolsOpen ? 60 : 76;
  const across = (count: number) => Math.floor((barInside - barGap * (count - 1)) / count);
  const perRow = across(barButtons) * 1.15 >= widest * viewport.fontScale ? barButtons : 2;
  const barButton = { width: across(perRow), textScale: Math.max(1, across(perRow) / widest) };
  const locked = phase !== 'idle';
  const teach =
    mode === 'feedback' && feedback.canTeach ? (
      <CameraAction
        bar={toolsOpen ? barButton : undefined}
        solid={solid}
        icon={feedback.teaching ? 'close-outline' : 'happy-outline'}
        {...(feedback.teaching ? strings.feedback.stopTeaching : strings.feedback.teach)}
        testID="camera-teach"
        disabled={locked}
        onPress={() => {
          setToolsOpen(false);
          feedback.teach();
        }}
      />
    ) : null;
  const describeScene =
    mode === 'background' ? (
      <CameraAction
        bar={toolsOpen ? barButton : undefined}
        solid={solid}
        icon={scene.busy ? 'close-outline' : 'document-text-outline'}
        {...(scene.busy ? strings.background.cancel : strings.background.describe)}
        disabled={locked}
        onPress={() => {
          setToolsOpen(false);
          if (scene.busy) scene.cancel();
          else void scene.describe();
        }}
        testID="camera-describe"
      />
    ) : null;
  const quickAction = teach ?? describeScene;
  const previewControl = (
    <Pressable
      style={{
        flexGrow: 1,
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: 10,
        minHeight: layout.minTouchTarget,
        minWidth: layout.minTouchTarget,
      }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={stalled ? t.retry : t.preview.label}
      accessibilityHint={stalled ? t.retryHint : t.preview.hint}
      onPress={stalled ? retryCamera : speakStatus}
      testID="camera-preview"
    >
      {cameraReady || centreMessage ? (
        <View
          pointerEvents="none"
          style={[styles.guidance, { backgroundColor: surface, borderColor: outline }]}
        >
          {glass}
          {cameraReady && mode === 'feedback' && liveFeedback ? (
            <View style={{ marginBottom: 4 }}>
              <Icon name="pulse-outline" color={colors.accent} size={36} />
            </View>
          ) : null}
          {cameraReady ? (
            <Text
              style={[
                captureType.action,
                captureFont,
                { textAlign: 'center', color: colors.textPrimary },
              ]}
            >
              {guidanceStatus === 'good' ? '✓ ' : guidanceStatus === 'problem' ? '! ' : ''}
              {guidanceText}
            </Text>
          ) : null}
          {centreMessage ? (
            <Text style={[captureType.body, captureFont, { color: colors.textPrimary }]}>
              {centreMessage}
            </Text>
          ) : null}
          {debugOverlay ? (
            <Text style={[captureType.body, captureFont, { color: colors.textSecondary }]}>
              {debugText}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
  const controls = toolsOpen ? (
    <>
      <CameraAction
        bar={barButton}
        solid={solid}
        icon="arrow-back"
        label={t.tools.close}
        hint={t.tools.back}
        onPress={() => setToolsOpen(false)}
        testID="camera-close-tools"
      />
      <CameraAction
        bar={barButton}
        solid={solid}
        icon="options-outline"
        label={t.shotSettings}
        hint={t.subject.hint}
        onPress={() => {
          setToolsOpen(false);
          router.push('/subject');
        }}
        disabled={locked}
        testID="camera-shot"
      />
      {teach}
      {mode === 'lighting' ? (
        <CameraAction
          bar={barButton}
          solid={solid}
          icon="compass-outline"
          {...strings.lighting.scan}
          disabled={locked}
          onPress={() => {
            setToolsOpen(false);
            beginScan();
          }}
          testID="camera-scan"
        />
      ) : null}
      {describeScene}
    </>
  ) : (
    <>
      {GUIDANCE_MODES.map((name) => (
        <CameraAction
          solid={solid}
          key={name}
          icon={MODE_ICONS[name]}
          label={t.mode.label(t.modes[name])}
          text={t.modes[name]}
          bar={barButton}
          hint={name === mode ? t.preview.hint : t.mode.hint}
          selected={name === mode}
          disabled={locked}
          onPress={() => chooseMode(name)}
          testID={`camera-mode-${name}`}
        />
      ))}
    </>
  );
  const flipControl = cameraAllowed ? (
    <CameraAction
      solid={solid}
      icon="camera-reverse"
      {...t.flip}
      onPress={flip}
      disabled={!otherDevice || (locked && (!isRecording || !cameraReady))}
      testID="camera-flip"
    />
  ) : (
    <CameraAction
      solid={solid}
      icon="settings-outline"
      {...strings.permissions.openSettings}
      onPress={() => {
        void Linking.openSettings().catch(() =>
          cues.say({
            id: 'sys.settings.failed',
            category: 'system',
            text: strings.permissions.settingsFailed,
            force: true,
          }),
        );
      }}
      testID="camera-open-settings"
    />
  );

  const toolsControl = toolsOpen ? null : (
    <CameraAction
      solid={solid}
      icon={scan.running || scene.busy ? 'close-outline' : 'construct-outline'}
      {...(scan.running
        ? strings.lighting.cancelScan
        : scene.busy
          ? strings.background.cancel
          : t.tools)}
      onPress={() => {
        if (scan.running) scan.cancel();
        else if (scene.busy) scene.cancel();
        else setToolsOpen(true);
      }}
      disabled={locked}
      testID="camera-tools"
    />
  );
  const homeControl = (
    <CameraAction
      solid={solid}
      icon="home-outline"
      {...strings.onboarding.home}
      testID="camera-home"
      disabled={locked}
      onPress={() => {
        if (useSession.getState().recordingPhase !== 'idle') return;
        cues.clear();
        router.replace('/welcome');
      }}
    />
  );
  const recordControl = (
    <AnimatedPressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={stopAction || quietTake ? t.record.stopLabel : t.record.idleLabel}
      accessibilityHint={quietTake ? undefined : recordHint}
      accessibilityState={{
        busy: recordBusy,
        disabled: recordBusy,
      }}
      disabled={recordBusy}
      focusable={!recordBusy}
      onFocus={() => setRecordFocused(true)}
      onBlur={() => setRecordFocused(false)}
      onPressIn={() => {
        setRecordPressed(true);
        recordMotion.onPressIn();
      }}
      onPressOut={() => {
        setRecordPressed(false);
        recordMotion.onPressOut();
      }}
      onPress={() => toggleRecording(true)}
      testID="camera-record"
      style={[
        styles.center,
        {
          minWidth: layout.minTouchTarget,
          maxWidth: '100%',
          minHeight: 88,
          paddingVertical: 4,
          alignSelf: 'center',
          borderRadius: 24,
          backgroundColor: 'transparent',
          borderWidth: 2,
          borderColor: recordFocused || recordPressed ? colors.textPrimary : 'transparent',
          transform: recordMotion.transform,
        },
      ]}
    >
      {/* Shape, not only colour, shows state: circle = ready, square = recording. */}
      <View
        style={[
          styles.center,
          {
            width: 68,
            height: 68,
            borderRadius: 34,
            borderWidth: 3,
            borderColor: colors.textPrimary,
            backgroundColor: colors.background,
            boxShadow: solid ? undefined : sapphire.cameraLight,
          },
        ]}
      >
        <View
          style={{
            width: isRecording ? 30 : 54,
            height: isRecording ? 30 : 54,
            borderRadius: isRecording ? 7 : 27,
            backgroundColor: isRecording ? colors.problem : colors.textPrimary,
          }}
        />
      </View>
      <View
        style={{
          backgroundColor: surface,
          borderRadius: 13,
          marginTop: 4,
          paddingHorizontal: 12,
          paddingVertical: 2,
        }}
      >
        {solid ? null : <Glass radius={13} />}
        <Text
          style={[
            styles.actionText,
            captureType.action,
            { color: colors.textPrimary, marginTop: 0 },
          ]}
        >
          {stopAction || quietTake ? t.record.stopLabel : t.record.idleLabel}
        </Text>
      </View>
    </AnimatedPressable>
  );
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <StatusBar style="light" />

      {cameraAllowed && device ? (
        <View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Camera
            key={attempt}
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            device={device}
            mirrorMode="auto"
            isActive={screenLive}
            outputs={outputs}
            onLayout={(event) => setPreviewSize(event.nativeEvent.layout)}
            onConfigured={recorder.onConfigured}
            onStarted={() => {
              if (generation.current !== attempt || useSession.getState().facing !== facing) return;
              retried.current = false;
              setStalled(false);
              switching.current = false;
              setCameraReady(true);
              applyAudioSession();
              const controller = cameraRef.current?.controller;
              if (controller && initializedDevice.current !== device.id) {
                initializedDevice.current = device.id;
                const factor = controller.displayableZoomFactor;
                if (Number.isFinite(factor) && factor > 0) {
                  try {
                    controller.setZoom(
                      Math.max(
                        controller.minZoom,
                        Math.min(controller.maxZoom, controller.zoom / factor),
                      ),
                    );
                  } catch (error) {
                    console.warn('Could not initialize zoom', error);
                  }
                }
              }
            }}
            onPreviewStarted={() => {
              // Switching cameras can restart only the preview on a running session.
              if (generation.current !== attempt || useSession.getState().facing !== facing) return;
              retried.current = false;
              setStalled(false);
              switching.current = false;
              setCameraReady(true);
            }}
            onStopped={() => {
              if (generation.current === attempt && useSession.getState().facing === facing)
                setCameraReady(false);
            }}
            onError={(error) => {
              console.warn('Camera error', error);
              if (switching.current && useSession.getState().facing === facing) {
                switchFailed.current = true;
                switching.current = false;
                void recorder.stop();
              }
              if (generation.current === attempt && useSession.getState().recordingPhase === 'idle')
                setCameraReady(false);
            }}
            onInterruptionStarted={() => {
              if (['starting', 'recording'].includes(useSession.getState().recordingPhase)) {
                recorder.interrupt();
                cues.say({ id: 'sys.interrupted', category: 'system', text: t.interrupted });
              }
            }}
            allowHapticsAndSystemSoundsPlayback
            resizeMode="cover"
          />
        </View>
      ) : null}

      {insets.top > 0 ? (
        <View
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: edge.top,
            backgroundColor: solid ? colors.background : 'transparent',
            experimental_backgroundImage: solid ? undefined : sapphire.statusShade,
          }}
        />
      ) : null}
      {!solid ? <FloorLight camera /> : null}
      <StatusBorder
        status={
          screenLive && cameraReady && (mode === 'framing' || mode === 'lighting')
            ? guidanceStatus
            : null
        }
      />
      {screenLive && cameraReady && mode === 'framing' && !debugOverlay ? (
        <FaceCorners boxes={framing.boxes} size={previewSize} />
      ) : null}
      {debugOverlay && framing.result.box ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            zIndex: 2,
            left: framing.result.box.x * previewSize.width,
            top: framing.result.box.y * previewSize.height,
            width: framing.result.box.width * previewSize.width,
            height: framing.result.box.height * previewSize.height,
            borderColor: colors.adjust,
            borderWidth: 2,
            borderStyle: 'dashed',
          }}
        />
      ) : null}

      <View
        style={[
          styles.fill,
          styles.layerControls,
          {
            paddingTop: edge.top,
            paddingBottom: edge.bottom,
            paddingLeft: insets.left + 8,
            paddingRight: insets.right + 8,
          },
        ]}
      >
        <View {...hiddenWhileQuiet} pointerEvents="box-none" style={styles.topRow}>
          <View style={[styles.pill, pill]}>
            {glass}
            {homeControl}
          </View>
          {toolsControl ? (
            <View style={[styles.pill, pill]}>
              {glass}
              {toolsControl}
            </View>
          ) : null}
        </View>
        <ScrollView
          {...hiddenWhileQuiet}
          testID="camera-status"
          style={styles.fill}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {isRecording ? (
            <Text
              style={[
                typography.timer,
                styles.timer,
                { color: colors.textPrimary, backgroundColor: sapphire.backplate },
              ]}
              accessibilityLabel={t.timerLabel(strings.common.duration(minutes * 60 + seconds))}
            >{`● ${formatClock(elapsed)}`}</Text>
          ) : null}
          {previewControl}
          {!toolsOpen && quickAction ? (
            <View
              style={{
                alignSelf: 'center',
                backgroundColor: surface,
                borderRadius: GLASS_RADIUS,
                paddingHorizontal: 10,
              }}
            >
              {glass}
              {quickAction}
            </View>
          ) : null}
        </ScrollView>
        <View
          testID="camera-toolbar"
          pointerEvents="box-none"
          style={
            wide
              ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }
              : undefined
          }
        >
          <View
            {...hiddenWhileQuiet}
            style={[
              styles.toolbar,
              { width: stripWidth, backgroundColor: surface, borderColor: outline },
            ]}
          >
            {glass}
            <View
              testID="camera-bar"
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: barGap,
                justifyContent: 'center',
              }}
            >
              {controls}
            </View>
          </View>
          <View
            testID="camera-shutter"
            pointerEvents="box-none"
            style={[styles.shutterRow, wide && { gap: 8 }]}
          >
            {wide ? null : <View style={styles.fill} />}
            {recordControl}
            <View
              {...hiddenWhileQuiet}
              pointerEvents="box-none"
              style={wide ? undefined : [styles.fill, { alignItems: 'flex-end' }]}
            >
              <View style={[styles.pill, pill]}>
                {glass}
                {flipControl}
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function FaceCorners({
  boxes,
  size,
}: {
  boxes: StoreApi<{ box: Box | null }>;
  size: { width: number; height: number };
}) {
  const box = useStore(boxes, (s) => s.box);
  if (!box) return null;
  const width = box.width * size.width,
    height = box.height * size.height;
  if (width < 32 || height < 32) return null;
  const side = Math.min(34, width / 3, height / 3);
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="face-corners"
      style={{
        position: 'absolute',
        left: box.x * size.width,
        top: box.y * size.height,
        width,
        height,
      }}
    >
      <Viewfinder side={side} />
    </View>
  );
}

function CameraAction({
  solid,
  icon,
  label,
  text,
  hint,
  onPress,
  selected,
  bar,
  disabled,
  testID,
}: {
  solid: boolean;
  icon: IconName;
  label: string;
  text?: string;
  hint: string;
  onPress: () => void;
  selected?: boolean;
  /** Set for buttons in the bottom bar: their width, and how far text may grow inside it. */
  bar?: { width: number; textScale: number };
  disabled?: boolean;
  testID: string;
}) {
  const { colors, layout } = useTheme('dark');
  const [focused, setFocused] = useState(false);
  const { fontScale } = useWindowDimensions();
  const palette = selected ? colors.primaryButton : colors.secondaryButton;
  const edge = solid ? colors.textPrimary : selected ? sapphire.tintEdge : palette.border;
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, selected }}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.center,
        {
          minWidth: layout.minTouchTarget,
          minHeight: layout.minTouchTarget,
          width: bar?.width,
          borderRadius: bar ? GLASS_RADIUS - 5 : GLASS_RADIUS - 1,
          paddingVertical: 4,
          paddingHorizontal: 2,
          backgroundColor: !selected
            ? 'transparent'
            : solid
              ? palette.background
              : sapphire.tintGlass,
          boxShadow: selected && !solid ? sapphire.chipLight : undefined,
          borderColor:
            focused || pressed ? colors.textPrimary : selected || disabled ? edge : 'transparent',
          borderWidth: focused || pressed ? layout.focusRingWidth : layout.buttonBorderWidth,
          borderStyle: disabled ? 'dashed' : 'solid',
        },
      ]}
    >
      <Icon name={icon} color={palette.text} size={bar ? 20 : 22} />
      {selected ? (
        <View style={{ position: 'absolute', top: 4, right: 4 }}>
          <Icon name="checkmark-circle" color={palette.text} size={16} />
        </View>
      ) : null}
      <Text
        maxFontSizeMultiplier={bar?.textScale}
        numberOfLines={bar && text ? 1 : undefined}
        adjustsFontSizeToFit={!!(bar && text)}
        minimumFontScale={0.85}
        style={[
          styles.actionText,
          bar || fontScale > 1.3 ? captureType.navigation : { fontSize: 14, lineHeight: 20 },
          { color: palette.text },
        ]}
      >
        {text ?? label}
      </Text>
    </Pressable>
  );
}

function useElapsed(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  // `now` can be a moment older than `startedAt` until the first tick; clamp to 0.
  return startedAt === null ? 0 : Math.max(0, now - startedAt);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  actionText: { ...captureFont, fontWeight: '600', textAlign: 'center', marginTop: 3 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  shutterRow: { flexDirection: 'row', alignItems: 'center', minHeight: 104 },
  pill: { minWidth: 74, borderRadius: GLASS_RADIUS, borderWidth: 1 },
  timer: { alignSelf: 'center', borderRadius: 14, overflow: 'hidden', paddingHorizontal: 12 },
  toolbar: {
    alignSelf: 'center',
    borderRadius: GLASS_RADIUS,
    borderWidth: 1,
    padding: 3,
  },
  layerControls: { zIndex: 2, gap: 8 },
  guidance: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: GLASS_RADIUS,
    borderWidth: 1,
    alignItems: 'center',
    maxWidth: '100%',
  },
});
