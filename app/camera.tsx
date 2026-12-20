import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, VisionCamera, useCameraDevice, type CameraRef } from 'react-native-vision-camera';

import { useBackgroundCamera } from '@/features/background/useBackgroundCamera';
import { useSceneDescription } from '@/features/background/useSceneDescription';
import { useModels, refreshModels, deleteModel } from '@/features/background/models';
import { applyAudioSession } from '@/audio/audioSession';
import { AccessibleButton, StatusBorder, usePressMotion, type IconName } from '@/components';
import { cues } from '@/cues';
import { useSpokenObservation } from '@/cues/useSpokenObservation';
import { useFeedbackCamera } from '@/features/feedback/useFeedbackCamera';
import { useFraming } from '@/features/framing/useFraming';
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
import { useSession } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';
import { useTheme } from '@/theme';
import { useScreenAnnouncement } from '@/utils/accessibility';
import { formatClock, splitDuration } from '@/utils/time';

import { isHardwareButtonSupported } from '../modules/lumi-hardware-buttons';

const t = strings.camera;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const MODE_ICONS: Record<keyof typeof t.modes, IconName> = {
  framing: 'scan-outline',
  lighting: 'sunny-outline',
  feedback: 'pulse-outline',
  background: 'image-outline',
};

export default function CameraScreen() {
  const { colors, typography, spacing, layout } = useTheme('dark');
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const compactControls = viewport.fontScale > 1.4 || viewport.height < 600 || viewport.width < 360;
  const isFocused = useIsFocused();
  const appActive = useAppActive();

  const [toolsOpen, setToolsOpen] = useState(false);
  const mode = useSession((s) => s.mode);
  const setMode = useSession((s) => s.setMode);
  const facing = useSession((s) => s.facing);
  const device = useCameraDevice(
    facing,
    facing === 'back' ? { physicalDevices: ['wide-angle', 'ultra-wide-angle'] } : undefined,
  );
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
  const volumeButton = isHardwareButtonSupported();
  const debugOverlay = useSettings((s) => s.debugOverlay);
  const screenLive = isFocused && appActive;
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
    screenLive && cameraAllowed && cameraReady && subject.kind === 'face' && mode === 'framing',
    previewSize,
    true,
    observeFraming,
  );
  const background = useBackgroundCamera(
    cameraRef,
    screenLive && cameraAllowed && cameraReady && (mode === 'framing' || mode === 'background'),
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
  const lightingActive = screenLive && cameraAllowed && cameraReady && mode === 'lighting';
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
    screenLive && cameraAllowed && cameraReady && mode === 'feedback',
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
        : strings.lighting.states[lighting.result.state];
  const guidanceText =
    mode === 'background'
      ? background.status === 'unavailable'
        ? strings.background.unavailable
        : background.summary()
      : mode === 'lighting'
        ? lightingText
        : mode === 'feedback'
          ? !liveFeedback
            ? strings.feedback.off
            : strings.feedback.status(feedback.observation, feedback.poseStatus)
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
    previewActive && mode === 'feedback' && liveFeedback
      ? strings.feedback.expression(feedback.observation)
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

  useScreenAnnouncement(
    compactControls ? `${t.preview.label}. ${t.compactControls}` : t.screenAnnouncement,
    phase === 'idle',
  );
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
      onStarted: () => {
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
          text: micAllowed ? t.recordingStarted : `${t.recordingStarted}. ${t.micOff}`,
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
      onFinished: () => {
        cues.say({
          id: `sys.rec.stop.${Date.now()}`,
          category: 'system',
          text: t.recordingStopped,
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

  const toggleRecording = useCallback(() => {
    const current = useSession.getState().recordingPhase;
    if (current === 'recording') {
      recorder.stop();
    } else if (current === 'idle') {
      if (!cameraReady) {
        cues.say({ id: 'sys.notReady', category: 'system', text: t.status.notReady, force: true });
        return;
      }
      cameraRef.current?.cancelZoomAnimation();
      permissionRequest.current?.abort();
      scene.cancel();
      setToolsOpen(false);
      recorder.start();
    }
  }, [cameraReady, recorder, scene]);

  const flip = useCallback(() => {
    if (useSession.getState().recordingPhase !== 'idle') {
      cues.say({ id: 'sys.notWhileRecording', category: 'system', text: t.notWhileRecording });
      return;
    }
    scanRequested.current = false;
    const next = useSession.getState().facing === 'front' ? 'back' : 'front';
    setCameraReady(false);
    retried.current = false;
    setStalled(false);
    setFacing(next);
    cues.say({ id: `sys.facing.${next}`, category: 'system', text: t.facing[next], force: true });
  }, [setFacing]);

  // Say the new mode out loud: a changed button label alone is easy to miss with TalkBack.
  // Choosing Feedback means the user wants feedback, so it switches live feedback on.
  const cycleMode = () => {
    if (scene.busy) scene.cancel();
    const next =
      mode === 'framing'
        ? 'lighting'
        : mode === 'lighting'
          ? 'feedback'
          : mode === 'feedback'
            ? 'background'
            : 'framing';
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
      ...(mode === 'framing' || mode === 'background' ? [background.output] : []),
      ...(mode === 'lighting' ? [lighting.output] : []),
      ...(mode === 'feedback' ? [feedback.output] : []),
    ],
    [recorder.outputs, background.output, mode, lighting.output, feedback.output],
  );
  useHardwareButton(screenLive && cameraReady, toggleRecording);
  useVoiceCommands(
    screenLive &&
      micAllowed &&
      speechAllowed &&
      (phase === 'idle' || (voiceWhileRecording && isRecording)),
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
  const recordHint = [stopAction ? t.record.stopHint : t.record.idleHint]
    .concat(!stopAction && !micAllowed ? [t.micOff] : [])
    .concat(volumeButton ? [t.record.volumeHint] : [])
    .join('. ');
  const centreMessage = !cameraAllowed
    ? strings.permissions.camera.screenText
    : !cameraReady
      ? stalled
        ? t.retry
        : t.starting
      : !micAllowed && !isRecording
        ? t.micOff
        : null;
  const debugText =
    mode === 'lighting'
      ? strings.lighting.debug(lighting.result.overall, lighting.result.face)
      : mode === 'framing'
        ? strings.framing.debug(framing.fps, framing.result.box)
        : t.debugFramingOnly;

  const buttonStyle = compactControls ? undefined : { flex: 1, paddingHorizontal: spacing.xs };
  const flipControl = (
    <AccessibleButton
      scheme="dark"
      label={t.flip.label}
      hint={t.flip.hint}
      icon="camera-reverse"
      stacked={!compactControls}
      text={compactControls ? t.flip.label : t.flipShort}
      variant="primary"
      style={buttonStyle}
      onPress={flip}
      disabled={phase !== 'idle'}
      testID="camera-flip"
    />
  );
  const guidanceBox =
    cameraReady && !compactControls ? (
      <View
        pointerEvents="none"
        style={[styles.guidance, { backgroundColor: colors.surfaceOverlay }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={[typography.status, { color: colors.textPrimary }]}>
          {guidanceStatus === 'good' ? '✓ ' : guidanceStatus === 'problem' ? '! ' : '↔ '}
          {guidanceText}
        </Text>
        {debugOverlay ? (
          <Text style={[typography.body, { color: colors.textSecondary }]}>{debugText}</Text>
        ) : null}
      </View>
    ) : null;
  // The status area fills only the space between the top and bottom controls, so it never sits
  // under a button where TalkBack or a finger could reach it instead of that button.
  const previewControl = (
    <Pressable
      style={
        compactControls
          ? { minHeight: 160, minWidth: 60, justifyContent: 'center', alignItems: 'center' }
          : [styles.fill, { minHeight: layout.minTouchTarget }]
      }
      accessible
      accessibilityRole="button"
      accessibilityLabel={stalled ? t.retry : t.preview.label}
      accessibilityHint={stalled ? undefined : t.preview.hint}
      onPress={stalled ? retryCamera : speakStatus}
      testID="camera-preview"
    >
      {guidanceBox}
      <View style={[styles.fill, styles.center]} pointerEvents="none">
        {centreMessage || compactControls ? (
          <View
            style={{
              backgroundColor: colors.surfaceOverlay,
              borderRadius: layout.cornerRadius,
              padding: spacing.md,
              marginHorizontal: spacing.md,
            }}
          >
            <Text style={[typography.body, styles.centerText, { color: colors.textPrimary }]}>
              {centreMessage ?? t.preview.label}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
  const permissionControl = (
    <AccessibleButton
      scheme="dark"
      icon="settings-outline"
      stacked={!compactControls}
      style={buttonStyle}
      label={strings.permissions.openSettings.label}
      hint={strings.permissions.openSettings.hint}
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
  const toolbar = (
    <View
      testID="camera-toolbar"
      style={{ flexDirection: compactControls ? 'column' : 'row', gap: spacing.sm }}
    >
      {toolsOpen ? (
        <>
          <AccessibleButton
            scheme="dark"
            icon="arrow-back"
            label={t.tools.close}
            text={strings.common.back.label}
            hint={t.tools.back}
            stacked={!compactControls}
            style={buttonStyle}
            onPress={() => setToolsOpen(false)}
            testID="camera-close-tools"
          />
          <AccessibleButton
            scheme="dark"
            icon="options-outline"
            label={t.shotSettings}
            hint={t.subject.hint}
            stacked={!compactControls}
            style={buttonStyle}
            onPress={() => {
              setToolsOpen(false);
              router.push('/subject');
            }}
            disabled={phase !== 'idle'}
            testID="camera-shot"
          />
          {mode === 'lighting' ? (
            <AccessibleButton
              scheme="dark"
              icon={scan.running ? 'close-outline' : 'compass-outline'}
              label={scan.running ? strings.lighting.cancelScan.label : strings.lighting.scan.label}
              hint={scan.running ? strings.lighting.cancelScan.hint : strings.lighting.scan.hint}
              stacked={!compactControls}
              style={buttonStyle}
              disabled={phase !== 'idle'}
              onPress={() => {
                setToolsOpen(false);
                beginScan();
              }}
              testID="camera-scan"
            />
          ) : null}
          {mode === 'background' ? (
            <AccessibleButton
              scheme="dark"
              icon={scene.busy ? 'close-outline' : 'document-text-outline'}
              label={
                scene.busy ? strings.background.cancel.label : strings.background.describe.label
              }
              hint={scene.busy ? strings.background.cancel.hint : strings.background.describe.hint}
              stacked={!compactControls}
              style={buttonStyle}
              disabled={phase !== 'idle'}
              onPress={() => {
                setToolsOpen(false);
                if (scene.busy) scene.cancel();
                else void scene.describe();
              }}
              testID="camera-describe"
            />
          ) : null}
        </>
      ) : (
        <>
          <AccessibleButton
            scheme="dark"
            icon={MODE_ICONS[mode]}
            label={t.mode.label(t.modes[mode])}
            hint={t.mode.hint}
            text={t.modes[mode]}
            stacked={!compactControls}
            style={buttonStyle}
            disabled={phase !== 'idle'}
            onPress={cycleMode}
            testID="camera-mode"
          />
          {cameraAllowed ? flipControl : permissionControl}
          <AccessibleButton
            scheme="dark"
            icon={scan.running || scene.busy ? 'close-outline' : 'construct-outline'}
            label={
              scan.running
                ? strings.lighting.cancelScan.label
                : scene.busy
                  ? strings.background.cancel.label
                  : t.tools.label
            }
            hint={
              scan.running
                ? strings.lighting.cancelScan.hint
                : scene.busy
                  ? strings.background.cancel.hint
                  : t.tools.hint
            }
            stacked={!compactControls}
            style={buttonStyle}
            onPress={() => {
              if (scan.running) scan.cancel();
              else if (scene.busy) scene.cancel();
              else if (mode === 'lighting' || mode === 'background') setToolsOpen(true);
              else router.push('/subject');
            }}
            disabled={phase !== 'idle'}
            testID="camera-subject"
          />
        </>
      )}
    </View>
  );
  const recordControl = (
    <AnimatedPressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={stopAction ? t.record.stopLabel : t.record.idleLabel}
      accessibilityHint={recordHint}
      accessibilityState={{
        busy: phase === 'starting' || phase === 'stopping',
        disabled: phase === 'starting' || phase === 'stopping',
      }}
      disabled={phase === 'starting' || phase === 'stopping'}
      focusable={phase !== 'starting' && phase !== 'stopping'}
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
      onPress={toggleRecording}
      testID="camera-record"
      style={[
        styles.center,
        {
          width: layout.recordButtonSize,
          height: layout.recordButtonSize,
          borderRadius: layout.recordButtonSize / 2,
          backgroundColor: colors.primaryButton.background,
          borderWidth: layout.focusRingWidth,
          borderColor: recordFocused
            ? colors.primaryButton.text
            : recordPressed
              ? colors.textPrimary
              : colors.primaryButton.border,
          transform: recordMotion.transform,
        },
      ]}
    >
      {/* Shape, not only colour, shows state: circle = ready, square = recording. */}
      <View
        style={{
          width: isRecording ? 32 : 40,
          height: isRecording ? 32 : 40,
          borderRadius: isRecording ? 6 : 20,
          backgroundColor: colors.primaryButton.text,
        }}
      />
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
              if (generation.current !== attempt) return;
              retried.current = false;
              setStalled(false);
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
              if (generation.current !== attempt) return;
              retried.current = false;
              setStalled(false);
              setCameraReady(true);
            }}
            onStopped={() => {
              if (generation.current === attempt) setCameraReady(false);
            }}
            onError={(error) => {
              console.warn('Camera error', error);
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

      <StatusBorder status={screenLive && cameraReady ? guidanceStatus : null} />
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

      {/* Controls share one column, top to bottom in reading order. Nothing overlaps, so larger
          display or text sizes push the status area smaller instead of cutting buttons off. */}
      {!compactControls ? (
        <View
          style={[
            styles.fill,
            styles.layerControls,
            {
              paddingTop: edge.top,
              paddingBottom: edge.bottom,
              paddingLeft: edge.left,
              paddingRight: edge.right,
              gap: spacing.sm,
            },
          ]}
          pointerEvents="box-none"
        >
          <View style={styles.row} pointerEvents="box-none">
            {isRecording ? (
              <View
                style={{
                  backgroundColor: colors.surfaceOverlay,
                  borderRadius: layout.cornerRadius,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                }}
                accessible
                accessibilityRole="text"
                accessibilityLabel={t.timerLabel(strings.common.duration(minutes * 60 + seconds))}
              >
                <Text style={[typography.timer, { color: colors.textPrimary }]}>
                  {`● ${formatClock(elapsed)}`}
                </Text>
              </View>
            ) : null}
          </View>
          {previewControl}
          {toolbar}
          <View style={styles.center}>{recordControl}</View>
        </View>
      ) : null}
      {compactControls ? (
        <ScrollView
          style={[StyleSheet.absoluteFill, { zIndex: 3 }]}
          contentContainerStyle={{
            paddingTop: edge.top,
            paddingBottom: edge.bottom,
            paddingLeft: edge.left,
            paddingRight: edge.right,
            gap: spacing.md,
          }}
          testID="camera-scroll-controls"
        >
          {isRecording ? (
            <Text
              style={[
                typography.timer,
                { color: colors.textPrimary, backgroundColor: colors.surfaceOverlay },
              ]}
              accessibilityLabel={t.timerLabel(strings.common.duration(minutes * 60 + seconds))}
            >{`● ${formatClock(elapsed)}`}</Text>
          ) : null}
          {previewControl}
          <Text
            style={[
              typography.body,
              { color: colors.textPrimary, backgroundColor: colors.surfaceOverlay },
            ]}
          >
            {t.compactControls}
          </Text>
          {debugOverlay ? (
            <Text
              style={[
                typography.body,
                { color: colors.textPrimary, backgroundColor: colors.surfaceOverlay },
              ]}
            >
              {debugText}
            </Text>
          ) : null}
          <View style={{ alignItems: 'center' }}>{recordControl}</View>
          {toolbar}
        </ScrollView>
      ) : null}
    </View>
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
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },

  layerControls: { zIndex: 2 },
  guidance: { padding: 16, borderRadius: 16 },
});
