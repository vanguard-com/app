import { AppState } from 'react-native';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { fireEvent } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule as speech } from 'expo-speech-recognition';
import { cues } from '@/cues';
import { isSpeechClaimed } from '@/features/voice/speechLease';
import { defaultShot } from '@/features/framing/composition';
import { useSession } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';
import { strings } from '@/i18n';

jest.mock('@/features/voice/useVoiceCommands', () => ({ useVoiceCommands: jest.fn() }));
jest.mock('@/hooks/useAppActive', () => ({ useAppActive: () => true }));
jest.mock('@/features/permissions/permissions', () => ({
  ...jest.requireActual('@/features/permissions/permissions'),
  ensureMicrophonePermission: jest.fn(async () => true),
  ensureSpeechPermission: jest.fn(async () => true),
}));
jest.mock('@/cues/useCueEngineSync', () => ({ useCueEngineSync: jest.fn() }));
jest.mock('@/cues', () => ({
  waitForPreviewAudio: jest.fn(async () => {}),
  cues: {
    say: jest.fn(),
    clear: jest.fn(),
    clearCategory: jest.fn(),
    clearIds: jest.fn(),
    configure: jest.fn(),
    guideTone: jest.fn(),
  },
}));
beforeEach(() => {
  AppState.currentState = 'active';
  jest.clearAllMocks();
  useSession.getState().setComposition(defaultShot);
  useSettings.getState().update({ onboardingComplete: true, permissionsReviewed: true });
  jest.mocked(speech.supportsOnDeviceRecognition).mockReturnValue(true);
});
async function press(key: string) {
  fireEvent.press(screen.getByTestId(key));
  await act(async () => {});
}
it('reads the subject guidance and lets a creator confirm a local spoken suggestion', async () => {
  const view = renderRouter('./app', { initialUrl: '/subject' });
  await act(async () => {});
  await press('subject-repeat');
  expect(cues.say).toHaveBeenCalledWith(
    expect.objectContaining({ text: expect.stringContaining(strings.subject.guidanceHelp) }),
  );
  await press('subject-composition');
  await press('shot-speak');
  expect(speech.start).toHaveBeenCalledWith(
    expect.objectContaining({ requiresOnDeviceRecognition: true, continuous: false }),
  );
  expect(isSpeechClaimed()).toBe(true);
  const receive = jest
    .mocked(speech.addListener)
    .mock.calls.findLast(([name]) => name === 'result')![1] as (event: object) => void;
  await act(async () =>
    receive({ isFinal: true, results: [{ transcript: 'A wide shot with space on the right' }] }),
  );
  expect(isSpeechClaimed()).toBe(false);
  expect(screen.getByText('Left third')).toBeTruthy();
  expect(screen.getByText('Wide shot')).toBeTruthy();
  expect(useSession.getState().composition).toEqual(defaultShot);
  await press('shot-apply');
  expect(view.getPathname()).toBe('/camera');
  expect(useSession.getState().composition).toEqual({ position: 'left', size: 'wide' });
  expect(useSession.getState().mode).toBe('framing');
});
it('keeps the manual controls available when local speech is unavailable', async () => {
  jest.mocked(speech.supportsOnDeviceRecognition).mockReturnValue(false);
  renderRouter('./app', { initialUrl: '/composition' });
  await act(async () => {});
  await press('shot-speak');
  expect(speech.start).not.toHaveBeenCalled();
  expect(isSpeechClaimed()).toBe(false);
  await press('shot-position');
  await press('shot-distance');
  expect(screen.getByText('Left third')).toBeTruthy();
  expect(screen.getByText('Close-up')).toBeTruthy();
  expect(useSession.getState().composition).toEqual(defaultShot);
});
it('cancels listening without applying a late suggestion', async () => {
  renderRouter('./app', { initialUrl: '/composition' });
  await act(async () => {});
  await press('shot-speak');
  const receive = jest
    .mocked(speech.addListener)
    .mock.calls.findLast(([name]) => name === 'result')![1] as (event: object) => void;
  await press('shot-speak');
  expect(speech.abort).toHaveBeenCalled();
  expect(isSpeechClaimed()).toBe(false);
  await act(async () => receive({ isFinal: true, results: [{ transcript: 'Left' }] }));
  expect(screen.getByText('Anywhere safe')).toBeTruthy();
});
