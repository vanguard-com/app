import { useRef } from 'react';
import * as Reanimated from 'react-native-reanimated';
import { fireEvent } from '@testing-library/react-native';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { VisionCamera, useVideoOutput } from 'react-native-vision-camera';
import { cues } from '@/cues';
import * as permissions from '@/features/permissions/permissions';
import { GUIDE_TONES } from '@/cues/guideTones';
import { unsavedRecording } from '@/features/recording/files';
import { useSettings } from '@/store/settingsStore';
import { useSession } from '@/store/sessionStore';
import { strings } from '@/i18n';

jest.mock('@/features/voice/useVoiceCommands', () => ({ useVoiceCommands: jest.fn() }));
jest.mock('@/features/recording/files', () => ({ unsavedRecording: jest.fn(() => null) }));
jest.mock('@/cues/useCueEngineSync', () => ({ useCueEngineSync: jest.fn() }));
jest.mock('@/hooks/useAppActive', () => ({ useAppActive: () => true }));
jest.mock('@/hooks/useHardwareButton', () => ({ useHardwareButton: jest.fn() }));
jest.mock('../modules/lumi-hardware-buttons', () => ({ isHardwareButtonSupported: () => true }));
jest.mock('@/features/onboarding/useNarration', () => ({
  useNarration: () => ({ replay: jest.fn(), stop: jest.fn() }),
}));
jest.mock('@/cues', () => ({
  cues: {
    say: jest.fn(),
    configure: jest.fn(),
    clear: jest.fn(),
    clearCategory: jest.fn(),
    startVisit: jest.fn(),
    clearIds: jest.fn(),
    guideTone: jest.fn(),
  },
}));
jest.mock('@/features/permissions/permissions', () => ({
  ...jest.requireActual('@/features/permissions/permissions'),
  getPermissionStatus: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermission: jest.fn(async () => false),
  ensureCameraPermission: jest.fn(async () => false),
  ensureMicrophonePermission: jest.fn(async () => false),
  ensureSpeechPermission: jest.fn(async () => false),
  hasMicrophonePermission: () => false,
  hasSpeechPermission: jest.fn(async () => false),
}));
// Router's test-only Reanimated replacement needs native-like stable shared-value identities.
jest.spyOn(Reanimated, 'useSharedValue').mockImplementation(function useStableValue(initial) {
  const ref = useRef({
    value: initial,
    set(value: unknown) {
      this.value = value;
    },
  });
  return ref.current as unknown as Reanimated.SharedValue<typeof initial>;
});

beforeEach(() => {
  jest.clearAllMocks();
  useSettings.getState().reset();
  useSession.getState().stopRecording();
  useSession.getState().setLastRecording(null);
  jest.mocked(permissions.requestPermission).mockResolvedValue(false);
  (VisionCamera as unknown as { cameraPermissionStatus: string }).cameraPermissionStatus = 'denied';
  jest
    .mocked(permissions.getPermissionStatus)
    .mockResolvedValue({ granted: false, canAskAgain: true });
});
async function press(id: string) {
  fireEvent.press(screen.getByTestId(id));
  await act(async () => {});
}

it('teaches 5 lessons with 1 example each, then opens the camera without recording', async () => {
  const view = renderRouter('./app', { initialUrl: '/welcome' });
  await act(async () => {});
  await press('welcome-start');
  const lessons = strings.onboarding.lessons;
  expect(lessons).toHaveLength(5);
  for (const [index, lesson] of lessons.entries()) {
    expect(screen.getByText(strings.onboarding.lesson(index + 1, 5))).toBeTruthy();
    expect(screen.getByTestId('tutorial-try').props.accessibilityLabel).toBe('Hear example');
    await press('tutorial-try');
    expect(screen.getByText(lesson.example.join(' '))).toBeTruthy();
    if (index < 4) await press('tutorial-next');
  }
  expect(screen.queryByTestId('tutorial-next')).toBeNull();
  expect(screen.getByTestId('tutorial-camera').props.accessibilityLabel).toBe('Open camera');
  await press('tutorial-camera');
  expect(view.getPathname()).toBe('/permissions');
  expect(useSettings.getState().onboardingComplete).toBe(false);
  (VisionCamera as unknown as { cameraPermissionStatus: string }).cameraPermissionStatus =
    'authorized';
  await press('permission-next');
  expect(view.getPathname()).toBe('/camera');
  expect(useSettings.getState().onboardingComplete).toBe(true);
  expect(useSession.getState().recordingPhase).toBe('idle');
  expect(useSession.getState().lastRecording).toBeNull();
  const output = jest.mocked(useVideoOutput).mock.results.at(-1)!.value;
  expect(output.createRecorder).not.toHaveBeenCalled();
}, 15000);

it('plays the real beep after naming each direction, and stops when the lesson changes', async () => {
  jest.useFakeTimers();
  try {
    const view = renderRouter('./app', { initialUrl: '/tutorial' });
    await act(async () => {});
    await press('tutorial-next');
    jest.mocked(cues.say).mockImplementation((cue) => {
      cue.onFinished?.();
      return true;
    });
    await press('tutorial-try');
    act(() => jest.advanceTimersByTime(10000));
    expect(jest.mocked(cues.guideTone).mock.calls.map(([tone]) => tone)).toEqual([
      GUIDE_TONES.left,
      GUIDE_TONES.right,
      GUIDE_TONES.up,
      GUIDE_TONES.down,
    ]);
    expect(cues.say).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: 'Face in frame.', earcon: 'chime' }),
    );
    jest.mocked(cues.guideTone).mockClear();
    await press('tutorial-try');
    await press('tutorial-next');
    act(() => jest.advanceTimersByTime(10000));
    expect(cues.guideTone).not.toHaveBeenCalled();
    view.unmount();
  } finally {
    jest.mocked(cues.say).mockReset();
    jest.useRealTimers();
  }
});

it('replays from More without changing settings or an existing recording', async () => {
  (VisionCamera as unknown as { cameraPermissionStatus: string }).cameraPermissionStatus =
    'authorized';
  useSettings.getState().update({
    onboardingComplete: true,
    permissionsReviewed: true,
    voiceRate: 1.5,
    cueVolume: 0.4,
  });
  const recording = {
    uri: 'file:///existing.mp4',
    durationMs: 5000,
    hasAudio: true,
    savedToPhotos: true,
  };
  useSession.getState().setLastRecording(recording);
  const view = renderRouter('./app', { initialUrl: '/settings/more' });
  await act(async () => {});
  await press('setting-replay-tutorial');
  for (let i = 0; i < 4; i++) await press('tutorial-next');
  await press('tutorial-camera');
  expect(view.getPathname()).toBe('/camera');
  expect(useSettings.getState()).toMatchObject({ voiceRate: 1.5, cueVolume: 0.4 });
  expect(useSession.getState().lastRecording).toEqual(recording);
});

it('brings back a clip that was never saved', async () => {
  useSettings.getState().update({ onboardingComplete: true, permissionsReviewed: true });
  const clip = {
    uri: 'file:///documents/clip.mp4',
    durationMs: 5000,
    hasAudio: true,
    savedToPhotos: false,
  };
  jest.mocked(unsavedRecording).mockReturnValueOnce(clip);
  const view = renderRouter('./app', { initialUrl: '/' });
  await act(async () => {});
  expect(view.getPathname()).toBe('/review');
  expect(useSession.getState().lastRecording).toEqual(clip);
});

it('aborts a pending request when its screen closes and ignores the late result', async () => {
  let finish!: (allowed: boolean) => void;
  jest.mocked(permissions.requestPermission).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const view = renderRouter('./app', { initialUrl: '/settings/permission?kind=photos' });
  await act(async () => {});
  await press('permission-allow');
  const signal = jest.mocked(permissions.requestPermission).mock.calls.at(-1)![1];
  expect(signal?.aborted).toBe(false);
  view.unmount();
  expect(signal?.aborted).toBe(true);
  jest.mocked(cues.say).mockClear();
  await act(async () => finish(true));
  expect(cues.say).not.toHaveBeenCalled();
});

it('leaves a retry and navigation available after a native permission error', async () => {
  jest
    .mocked(permissions.requestPermission)
    .mockRejectedValueOnce(new Error('permission module failure'));
  renderRouter('./app', { initialUrl: '/permissions' });
  await act(async () => {});
  await press('permission-camera');
  expect(screen.getByText(strings.permissions.status.unavailable)).toBeTruthy();
  expect(screen.getByTestId('permission-next').props.accessibilityState.disabled).toBe(false);
  expect(cues.say).toHaveBeenCalledWith(
    expect.objectContaining({ text: strings.permissions.failed }),
  );
});
it('opens the access page for a missing camera without prompting for other permissions', async () => {
  const view = renderRouter('./app', { initialUrl: '/welcome' });
  await act(async () => {});
  await press('welcome-skip');
  expect(view.getPathname()).toBe('/permissions');
  await press('permission-next');
  expect(view.getPathname()).toBe('/permissions');
  (VisionCamera as unknown as { cameraPermissionStatus: string }).cameraPermissionStatus =
    'authorized';
  await press('permission-next');
  expect(view.getPathname()).toBe('/camera');
  expect(permissions.ensureMicrophonePermission).not.toHaveBeenCalled();
  expect(permissions.ensureSpeechPermission).not.toHaveBeenCalled();
});

it('asks a new user for every approval in turn, then opens Home even after refusals', async () => {
  const view = renderRouter('./app', { initialUrl: '/' });
  await act(async () => {});
  expect(view.getPathname()).toBe('/permissions');
  expect(screen.queryByTestId('header-back')).toBeNull();
  expect(screen.queryByTestId('onboarding-home')).toBeNull();
  // One button does it all. The list is only for reading.
  expect(screen.getAllByRole('button').map((b) => b.props.testID)).toEqual(['permission-next']);
  for (const kind of permissions.PERMISSION_KINDS)
    expect(screen.getByTestId('approval-' + kind)).toBeTruthy();
  expect(permissions.requestPermission).not.toHaveBeenCalled();
  jest.mocked(permissions.requestPermission).mockRejectedValueOnce(new Error('phone error'));
  jest
    .mocked(permissions.getPermissionStatus)
    .mockImplementation(async (kind) => ({ granted: kind === 'microphone', canAskAgain: true }));
  await press('permission-next');
  expect(jest.mocked(permissions.requestPermission).mock.calls.map(([kind]) => kind)).toEqual([
    'camera',
    'speech',
    'photos',
  ]);
  // No spoken explanation between the phone's own questions.
  expect(jest.mocked(permissions.requestPermission).mock.calls.map((call) => call[2])).toEqual([
    false,
    false,
    false,
  ]);
  expect(view.getPathname()).toBe('/welcome');
  expect(useSettings.getState().permissionsReviewed).toBe(true);
});

it('keeps approvals in Settings and off Home', async () => {
  const view = renderRouter('./app', { initialUrl: '/welcome' });
  await act(async () => {});
  expect(screen.queryByText('Approvals')).toBeNull();
  await press('welcome-settings');
  await press('setting-permissions');
  expect(view.getPathname()).toBe('/settings/permissions');
});

it('returns to every Home choice from camera, tools, later lessons, and lessons', async () => {
  useSettings.getState().update({ onboardingComplete: true, permissionsReviewed: true });
  (VisionCamera as unknown as { cameraPermissionStatus: string }).cameraPermissionStatus =
    'authorized';
  const view = renderRouter('./app', { initialUrl: '/welcome' });
  await act(async () => {});
  const expectHome = () => {
    expect(view.getPathname()).toBe('/welcome');
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      'Appearance, Midnight',
      'Camera',
      'Tutorial',
      'Settings',
    ]);
    expect(screen.getByTestId('welcome-version')).toBeTruthy();
  };
  expectHome();
  for (const route of ['camera', 'tools', 'lesson']) {
    if (route === 'camera' || route === 'tools') {
      await press('welcome-skip');
      expect(view.getPathname()).toBe('/camera');
      if (route === 'tools') await press('camera-tools');
      await press('camera-home');
    } else {
      await press('welcome-start');
      expect(screen.getByText('Lesson 1 of 5')).toBeTruthy();
      await press('tutorial-next');
      await press('onboarding-home');
    }
    expectHome();
  }
});

it('recovers a stuck camera without leaving the app and ignores the old camera callback', async () => {
  jest.useFakeTimers();
  (VisionCamera as unknown as { cameraPermissionStatus: string }).cameraPermissionStatus =
    'authorized';
  try {
    useSettings.getState().update({ onboardingComplete: true, permissionsReviewed: true });
    const view = renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    const camera = () => screen.getByTestId('vision-camera', { includeHiddenElements: true });
    expect(camera().props.isActive).toBe(true);
    const stale = camera().props.onStarted;
    act(() => jest.advanceTimersByTime(8000));
    act(() => stale());
    act(() => jest.advanceTimersByTime(8000));
    expect(screen.getByText('Camera did not start. Tap here to retry.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('camera-preview'));
    expect(screen.getByText('Starting camera')).toBeTruthy();
    act(() => camera().props.onPreviewStarted());
    expect(screen.queryByText('Starting camera')).toBeNull();
    expect(screen.getByTestId('camera-record')).toBeTruthy();
    view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('cycles colours with spoken labels and opens Settings from Home without starting setup', async () => {
  const view = renderRouter('./app', { initialUrl: '/welcome' });
  await act(async () => {});
  const moon = () => screen.queryByTestId('icon-moon-outline', { includeHiddenElements: true });
  const sun = () => screen.queryByTestId('icon-sunny-outline', { includeHiddenElements: true });
  expect([!!moon(), !!sun()]).toEqual([true, false]);
  for (const [mode, name] of [
    ['light', 'Light'],
    ['system', 'Device colours'],
    ['dark', 'Midnight'],
  ]) {
    await press('welcome-appearance');
    expect(useSettings.getState().appearance).toBe(mode);
    expect(screen.getByTestId('welcome-appearance').props.accessibilityLabel).toBe(
      'Appearance, ' + name,
    );
    expect([!!moon(), !!sun()]).toEqual([mode === 'dark', mode === 'light']);
  }
  await press('welcome-settings');
  expect(view.getPathname()).toBe('/settings');
  expect(permissions.requestPermission).not.toHaveBeenCalled();
  await press('header-back');
  expect(view.getPathname()).toBe('/welcome');
});
