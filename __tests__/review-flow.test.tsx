import * as Native from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { useRef } from 'react';
import * as Reanimated from 'react-native-reanimated';
import { router } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { useVideoOutput } from 'react-native-vision-camera';
import { cues } from '@/cues';
import { deleteRecording, keepRecording, saveToPhotos } from '@/features/recording/files';
import { shareRecording } from '@/features/recording/share';
import { useVoiceCommands } from '@/features/voice/useVoiceCommands';
import { isSpeechClaimed } from '@/features/voice/speechLease';
import { useSession } from '@/store/sessionStore';
import { useRecordingHistory } from '@/store/recordingHistory';
import { useSettings } from '@/store/settingsStore';

jest.mock('@/features/voice/useVoiceCommands', () => ({ useVoiceCommands: jest.fn() }));
jest.mock('@/cues/useCueEngineSync', () => ({ useCueEngineSync: jest.fn() }));
jest.mock('@/hooks/useAppActive', () => ({ useAppActive: () => true }));

// Router's test library replaces the global Reanimated mock with one that creates a new shared
// value every render. Foreground camera effects need the stable identity of native shared values.
jest.spyOn(Reanimated, 'useSharedValue').mockImplementation(function useStableValue(initial) {
  const ref = useRef({
    value: initial,
    set(value: unknown) {
      this.value = value;
    },
  });
  return ref.current as unknown as Reanimated.SharedValue<typeof initial>;
});
jest.mock('@/features/recording/files', () => ({
  keepRecording: jest.fn(() => 'file:///documents/clip.mp4'),
  saveToPhotos: jest.fn(async () => 'denied'),
  deleteRecording: jest.fn(),
  unsavedRecording: jest.fn(() => null),
}));
jest.mock('@/features/recording/share', () => ({ shareRecording: jest.fn(async () => 'opened') }));
jest.mock('@/cues', () => ({
  waitForPreviewAudio: jest.fn(async () => {}),
  cues: {
    say: jest.fn(),
    configure: jest.fn(),
    getState: jest.fn(() => ({ screenReaderOn: false, earphonesConnected: false })),
    clear: jest.fn(),
    clearCategory: jest.fn(),
    startVisit: jest.fn(),
    clearIds: jest.fn(),
    guideTone: jest.fn(),
  },
}));

const info = {
  uri: 'file:///documents/clip.mp4',
  durationMs: 12000,
  hasAudio: true,
  savedToPhotos: false,
};
function command(type: Parameters<Parameters<typeof useVoiceCommands>[1]>[0]) {
  act(() => jest.mocked(useVoiceCommands).mock.calls.at(-1)![1](type));
}
beforeEach(() => {
  jest.clearAllMocks();
  useSettings.getState().reset();
  useSettings.getState().update({ onboardingComplete: true });
  useSession.getState().stopRecording();
  useSession.getState().setLastRecording(info);
  useRecordingHistory.setState({ recordings: [info] });
  jest.mocked(saveToPhotos).mockResolvedValue('denied');
  jest.mocked(shareRecording).mockResolvedValue('opened');
});

// This path mounts the full router, camera, review and share sheet on a cold CI worker.
it('keeps the video before saving to Photos, then reaches Review and hands the local file to sharing', async () => {
  useSettings.getState().update({ autoSave: true });
  let captured!: (path: string) => Promise<void>;
  const recorder = {
    startRecording: jest.fn(async (done) => {
      captured = done;
    }),
    stopRecording: jest.fn(async () => {}),
  };
  // The global native mock returns a stable output with a mocked recorder factory.
  renderRouter('./app', { initialUrl: '/camera' });
  await act(async () => {});
  const output = jest.mocked(useVideoOutput).mock.results.at(-1)!.value;
  jest
    .mocked(output.createRecorder)
    .mockResolvedValue(recorder as unknown as Awaited<ReturnType<typeof output.createRecorder>>);
  act(() => screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.onStarted());
  command({ type: 'focusOn', subject: 'face' });
  expect(useSession.getState().subject).toEqual({ kind: 'face' });
  fireEvent.press(screen.getByTestId('camera-record'));
  await act(async () => {
    screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.onConfigured();
  });
  expect(useSession.getState().recordingPhase).toBe('recording');
  const config = jest.mocked(cues.configure);
  const configured = config.mock.calls.findIndex(([state]) => state.isRecording === true);
  const said = jest
    .mocked(cues.say)
    .mock.calls.findIndex(([cue]) => cue.id.startsWith('sys.rec.start'));
  expect(config.mock.invocationCallOrder[configured]).toBeLessThan(
    jest.mocked(cues.say).mock.invocationCallOrder[said],
  );
  const lens = useSession.getState().facing;
  const camera = () => screen.getByTestId('vision-camera', { includeHiddenElements: true }).props;
  const original = camera().outputs[0];
  fireEvent.press(screen.getByTestId('camera-flip'));
  expect(useSession.getState().facing).not.toBe(lens);
  expect(camera().outputs[0]).toBe(original);
  expect(recorder.stopRecording).not.toHaveBeenCalled();
  expect(useSession.getState().recordingPhase).toBe('recording');
  act(() => camera().onPreviewStarted());
  command({ type: 'switchCamera' });
  expect(useSession.getState().facing).toBe(lens);
  expect(recorder.startRecording).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('camera-record'));
  expect(recorder.stopRecording).toHaveBeenCalledTimes(1);
  await act(async () => {
    await captured('/temporary/camera.mp4');
  });
  expect(keepRecording).toHaveBeenCalledWith('/temporary/camera.mp4');
  expect(saveToPhotos).toHaveBeenCalledWith(
    info.uri,
    false,
    expect.objectContaining({ aborted: false }),
  );
  expect(config).toHaveBeenLastCalledWith({ isRecording: false });
  expect(jest.mocked(keepRecording).mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(saveToPhotos).mock.invocationCallOrder[0],
  );
  expect(useSession.getState().lastRecording?.savedToPhotos).toBe(false);
  expect(screen.getByTestId('review-save')).toBeTruthy();
  expect(screen.getByTestId('review-share')).toBeTruthy();
  command({ type: 'postVideo' });
  await act(async () => {});
  expect(shareRecording).toHaveBeenCalledWith(info.uri, expect.any(Function));
  expect(isSpeechClaimed()).toBe(false);
}, 15000);

it('prevents duplicate sharing and retake while the system sheet owns the file', async () => {
  let finish!: (result: 'opened') => void;
  jest.mocked(shareRecording).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  renderRouter('./app', { initialUrl: '/review' });
  await act(async () => {});
  fireEvent.press(screen.getByTestId('review-share'));
  expect(isSpeechClaimed()).toBe(true);
  command({ type: 'postVideo' });
  command({ type: 'retakeVideo' });
  expect(shareRecording).toHaveBeenCalledTimes(1);
  expect(deleteRecording).not.toHaveBeenCalled();
  expect(screen.getByTestId('review-retake').props.accessibilityState.disabled).toBe(true);
  await act(async () => finish('opened'));
  expect(isSpeechClaimed()).toBe(false);
  expect(useSession.getState().lastRecording?.uri).toBe(info.uri);
});

it('saves once, updates history, and retakes without removing the Photos copy', async () => {
  jest.mocked(saveToPhotos).mockResolvedValue('saved');
  renderRouter('./app', { initialUrl: '/review' });
  await act(async () => {});
  command({ type: 'saveVideo' });
  await act(async () => {});
  expect(useSession.getState().lastRecording?.savedToPhotos).toBe(true);
  expect(useRecordingHistory.getState().recordings[0].savedToPhotos).toBe(true);
  expect(screen.queryByTestId('review-save')).toBeNull();
  expect(screen.getByTestId('review-saved')).toBeTruthy();
  command({ type: 'saveVideo' });
  await act(async () => {});
  expect(saveToPhotos).toHaveBeenCalledTimes(1);
  command({ type: 'retakeVideo' });
  await act(async () => {});
  expect(deleteRecording).toHaveBeenCalledWith(info.uri);
  expect(useSession.getState().lastRecording).toBeNull();
  expect(useRecordingHistory.getState().recordings).toEqual([]);
});

it('asks before Retake or Back loses an unsaved video, then does what was chosen', async () => {
  const alert = jest.spyOn(Native.Alert, 'alert').mockImplementation(() => {});
  try {
    const view = renderRouter('./app', { initialUrl: '/welcome' });
    await act(async () => {});
    act(() => router.push('/review'));
    const choose = async (label: string) => {
      const button = alert.mock.calls.at(-1)![2]!.find((choice) => choice.text === label)!;
      await act(async () => button.onPress?.());
    };
    command({ type: 'retakeVideo' });
    fireEvent.press(screen.getByTestId('review-retake'));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe('Video not saved');
    expect(alert.mock.calls[0][2]!.map((choice) => choice.text)).toEqual([
      'Cancel',
      'Delete video',
      'Save to Photos',
    ]);
    await choose('Cancel');
    expect(deleteRecording).not.toHaveBeenCalled();
    // A refused save must keep both the clip and this screen.
    act(() => router.back());
    expect(alert).toHaveBeenCalledTimes(2);
    await choose('Save to Photos');
    expect(view.getPathname()).toBe('/review');
    expect(useSession.getState().lastRecording?.uri).toBe(info.uri);
    jest.mocked(saveToPhotos).mockResolvedValue('saved');
    act(() => router.back());
    await choose('Save to Photos');
    expect(view.getPathname()).toBe('/welcome');
    expect(deleteRecording).not.toHaveBeenCalled();
    act(() => useSession.getState().setLastRecording(info));
    act(() => router.push('/review'));
    act(() => router.back());
    await choose('Delete video');
    expect(view.getPathname()).toBe('/welcome');
    expect(deleteRecording).toHaveBeenCalledWith(info.uri);
    expect(useSession.getState().lastRecording).toBeNull();
  } finally {
    alert.mockRestore();
  }
});

it('cancels a pending share launch if Review unmounts before the sheet opens', async () => {
  let canOpen!: () => boolean;
  let finish!: (result: 'cancelled') => void;
  jest.mocked(shareRecording).mockImplementationOnce((_uri, allowed) => {
    canOpen = allowed!;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const view = renderRouter('./app', { initialUrl: '/review' });
  await act(async () => {});
  fireEvent.press(screen.getByTestId('review-share'));
  view.unmount();
  expect(canOpen()).toBe(false);
  await act(async () => finish('cancelled'));
  expect(isSpeechClaimed()).toBe(false);
});

it('opens playback with four Review actions and gives contextual voice help', async () => {
  renderRouter('./app', { initialUrl: '/review' });
  await act(async () => {});
  expect(screen.getAllByRole('button')).toHaveLength(4);
  command({ type: 'help' });
  expect(cues.say).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: expect.stringContaining('post video') }),
  );
  command({ type: 'playVideo' });
  await act(async () => {});
  expect(screen.getByTestId('playback-toggle').props.accessibilityLabel).toBe('Pause');
  expect(isSpeechClaimed()).toBe(true);
  fireEvent.press(screen.getByTestId('playback-toggle'));
  expect(isSpeechClaimed()).toBe(false);
});
it('remounts a stalled camera once and lets the user retry without leaving', async () => {
  jest.useFakeTimers();
  try {
    const view = renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    const camera = () => screen.getByTestId('vision-camera', { includeHiddenElements: true });
    const original = camera();
    act(() => jest.advanceTimersByTime(8000));
    expect(camera()).not.toBe(original);
    act(() => jest.advanceTimersByTime(8000));
    expect(screen.getByText(/Camera did not start/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('camera-preview'));
    expect(screen.queryByText(/Camera did not start/)).toBeNull();
    act(() => camera().props.onPreviewStarted());
    act(() => jest.advanceTimersByTime(18000));
    expect(screen.queryByText(/Starting camera|Camera did not start/)).toBeNull();
    // Tear down camera intervals on the same fake clock that created them.
    view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('only presents a ring for measured coverage, including a real zero and the checked time', async () => {
  const dims = jest
    .spyOn(jest.requireActual<typeof Native>('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 844, fontScale: 1, scale: 3 });
  try {
    renderRouter('./app', { initialUrl: '/review' });
    await act(async () => {});
    expect(screen.queryByTestId('review-meter')).toBeNull();
    const recordingSummary = {
      framingMeasuredMs: 8500,
      inFramePercent: 0,
      detectedPercent: 100,
      lightingMeasuredMs: 0,
      goodLightingPercent: null,
      darkTailMs: 0,
    };
    for (const inFramePercent of [0, 50, 92, 100]) {
      act(() =>
        useSession
          .getState()
          .setLastRecording({ ...info, recordingSummary: { ...recordingSummary, inFramePercent } }),
      );
      const label = `Time fully in frame, ${inFramePercent}%`;
      expect(screen.getByTestId('review-meter').props.accessibilityLabel).toBe(label);
      expect(screen.getAllByLabelText(label)).toHaveLength(1);
      expect(screen.getByText('Checked 8.5 of 12 seconds')).toBeTruthy();
    }
    act(() =>
      useSession.getState().setLastRecording({
        ...info,
        recordingSummary: { ...recordingSummary, detectedPercent: 0 },
      }),
    );
    expect(screen.queryByTestId('review-meter')).toBeNull();
    dims.mockReturnValue({ width: 390, height: 844, fontScale: 2.5, scale: 3 });
    act(() =>
      useSession.getState().setLastRecording({
        ...info,
        recordingSummary: { ...recordingSummary, inFramePercent: 92 },
      }),
    );
    expect(screen.queryByTestId('review-meter')).toBeNull();
    expect(screen.getByText('92%')).toBeTruthy();
    expect(screen.getByLabelText('Time fully in frame, 92%')).toBeTruthy();
    expect(screen.getByText('Checked 8.5 of 12 seconds')).toBeTruthy();
  } finally {
    dims.mockRestore();
  }
});

it('asks before capturing screen-reader speech and can start a guided clip with no audio track', async () => {
  const reader = jest
    .spyOn(Native.AccessibilityInfo, 'isScreenReaderEnabled')
    .mockResolvedValue(true);
  const alert = jest.spyOn(Native.Alert, 'alert').mockImplementation(() => {});
  try {
    useSettings.getState().update({ voiceCommandsWhileRecording: true });
    renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    const output = jest.mocked(useVideoOutput).mock.results.at(-1)!.value;
    let finish!: (path: string) => Promise<void>;
    const native = {
      startRecording: jest.fn(async (done) => {
        finish = done;
      }),
      stopRecording: jest.fn(async () => {}),
    };
    jest
      .mocked(output.createRecorder)
      .mockResolvedValue(native as unknown as Awaited<ReturnType<typeof output.createRecorder>>);
    act(() =>
      screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.onStarted(),
    );
    command({ type: 'startRecording' });
    fireEvent.press(screen.getByTestId('camera-record'));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(output.createRecorder).not.toHaveBeenCalled();
    const choices = alert.mock.calls[0][2]!;
    expect(alert.mock.calls[0][3]).toMatchObject({ cancelable: true, userInterfaceStyle: 'dark' });
    act(() => choices[0].onPress?.());
    expect(output.createRecorder).not.toHaveBeenCalled();
    expect(useSession.getState().recordingPhase).toBe('idle');
    fireEvent.press(screen.getByTestId('camera-record'));
    expect(alert).toHaveBeenCalledTimes(2);
    const reopened = alert.mock.calls[1][2]!;
    expect(choices.map((c) => c.text)).toEqual(['Cancel', 'Video only', 'Use microphone']);
    await act(async () => {
      reopened[1].onPress?.();
    });
    expect(native.startRecording).toHaveBeenCalledTimes(1);
    expect(useVideoOutput).toHaveBeenLastCalledWith(
      expect.objectContaining({ enablePersistentRecorder: true, enableAudio: false }),
    );
    expect(cues.configure).toHaveBeenCalledWith({ guidedVideoOnly: true });
    expect(jest.mocked(useVoiceCommands).mock.calls.at(-1)![0]).toBe(false);
    fireEvent.press(screen.getByTestId('camera-record'));
    await act(async () => {
      await finish('/temp/silent.mp4');
    });
    expect(useSession.getState().lastRecording?.hasAudio).toBe(false);
  } finally {
    reader.mockRestore();
    alert.mockRestore();
  }
}, 15000);

it('leaves only an unchanging Stop for the screen reader while the microphone records', async () => {
  const reader = jest
    .spyOn(Native.AccessibilityInfo, 'isScreenReaderEnabled')
    .mockResolvedValue(true);
  const alert = jest.spyOn(Native.Alert, 'alert').mockImplementation(() => {});
  try {
    renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    const output = jest.mocked(useVideoOutput).mock.results.at(-1)!.value;
    const native = {
      startRecording: jest.fn(async () => {}),
      stopRecording: jest.fn(async () => {}),
    };
    jest
      .mocked(output.createRecorder)
      .mockResolvedValue(native as unknown as Awaited<ReturnType<typeof output.createRecorder>>);
    const camera = () => screen.getByTestId('vision-camera', { includeHiddenElements: true }).props;
    act(() => camera().onStarted());
    expect(screen.getAllByRole('button').length).toBeGreaterThan(1);
    fireEvent.press(screen.getByTestId('camera-record'));
    const onlyStop = () => {
      const buttons = screen.getAllByRole('button');
      expect(buttons.map((b) => b.props.testID)).toEqual(['camera-record']);
      const { accessibilityLabel, accessibilityHint, accessibilityState } = buttons[0].props;
      return { accessibilityLabel, accessibilityHint, accessibilityState };
    };
    await act(async () => {
      alert.mock.calls[0][2]![2].onPress?.();
    });
    expect(useSession.getState().recordingPhase).toBe('starting');
    const before = onlyStop();
    expect(before.accessibilityLabel).toBe('Stop');
    await act(async () => {
      camera().onConfigured();
    });
    expect(useSession.getState().recordingPhase).toBe('recording');
    expect(onlyStop()).toEqual(before);
    fireEvent.press(screen.getByTestId('camera-record'));
    await act(async () => {});
    expect(native.stopRecording).toHaveBeenCalledTimes(1);
    expect(onlyStop()).toEqual(before);
  } finally {
    reader.mockRestore();
    alert.mockRestore();
  }
}, 15000);
