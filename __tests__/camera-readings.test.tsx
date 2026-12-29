import { act, renderRouter, screen } from 'expo-router/testing-library';
import { fireEvent } from '@testing-library/react-native';
import { cues } from '@/cues';
import { useSettings } from '@/store/settingsStore';

jest.mock('@/features/voice/useVoiceCommands', () => ({ useVoiceCommands: jest.fn() }));
jest.mock('@/hooks/useAppActive', () => ({ useAppActive: () => true }));
jest.mock('@/cues/useCueEngineSync', () => ({ useCueEngineSync: jest.fn() }));
jest.mock('@/cues', () => ({
  cues: {
    say: jest.fn(),
    clear: jest.fn(),
    clearCategory: jest.fn(),
    startVisit: jest.fn(),
    clearIds: jest.fn(),
    guideTone: jest.fn(),
  },
}));
jest.mock('@/features/background/useBackgroundCamera', () => ({
  useBackgroundCamera: () => ({
    output: {},
    status: 'ready',
    summary: () => 'In view: chair on the left.',
    speakStatus: jest.fn(),
    speed: () => ({ kind: null, took: 0 }),
  }),
}));
jest.mock('@/features/feedback/useFeedbackCamera', () => ({
  useFeedbackCamera: () => ({
    output: {},
    observation: { smiling: true, posture: 'unknown', eyeContact: null },
  }),
}));

it('reads stable results on one press, drops a stale reading after switching and keeps Framing isolated', async () => {
  jest.useFakeTimers();
  try {
    useSettings.getState().reset();
    useSettings.getState().update({ permissionsReviewed: true, onboardingComplete: true });
    const view = renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    const select = (mode: string) => fireEvent.press(screen.getByTestId('camera-mode-' + mode));
    const advance = (time: number) => act(() => jest.advanceTimersByTime(time));
    const readings = () =>
      jest
        .mocked(cues.say)
        .mock.calls.map(([cue]) => cue)
        .filter((cue) => cue.id.endsWith('.observation'))
        .map((cue) => cue.text);
    act(() =>
      screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.onPreviewStarted(),
    );
    select('background');
    expect(screen.getByText('In view: chair on the left.')).toBeTruthy();
    advance(1600);
    expect(readings()).toEqual(['In view: chair on the left.']);
    select('feedback');
    expect(screen.getByText('Smiling. You look happy.')).toBeTruthy();
    advance(1100);
    expect(readings()).toEqual(['In view: chair on the left.', 'Smiling. You look happy.']);
    select('background');
    advance(300);
    select('framing');
    jest.mocked(cues.say).mockClear();
    advance(7000);
    expect(readings()).toEqual([]);
    expect(
      jest
        .mocked(cues.say)
        .mock.calls.some(([cue]) => ['lighting', 'feedback', 'background'].includes(cue.category)),
    ).toBe(false);
    view.unmount();
  } finally {
    jest.useRealTimers();
  }
});
