import { AccessibilityInfo } from 'react-native';
import * as Speech from 'expo-speech';
import { cues, READER_SETTLE_MS, waitForPreviewAudio } from '@/cues';
import { DEFAULT_ENGINE_STATE } from '../engine';

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  cues.clear();
  cues.configure(DEFAULT_ENGINE_STATE);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('waits for the native stop and ignores a late preview callback after recording', async () => {
  let stopped!: () => void;
  jest.mocked(Speech.stop).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      stopped = resolve;
    }),
  );
  cues.say({ id: 'align', category: 'framing', text: 'Move left', force: true });
  const preview = jest.mocked(Speech.speak).mock.calls[0][1];
  cues.configure({ isRecording: true });
  const ready = jest.fn();
  const waiting = waitForPreviewAudio().then(ready);
  await jest.advanceTimersByTimeAsync(100);
  expect(ready).not.toHaveBeenCalled();
  stopped();
  await waiting;
  expect(Speech.stop).toHaveBeenCalledTimes(1);
  cues.configure({ isRecording: false });
  cues.say({ id: 'review', category: 'system', text: 'Review' });
  preview?.onStopped?.();
  expect(cues.isAudioBusy()).toBe(true);
});

it('waits for the matching VoiceOver announcement to finish', async () => {
  const remove = jest.fn();
  let finished!: (event: { announcement: string; success: boolean }) => void;
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_name, listener) => {
    finished = listener;
    return { remove } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>;
  });
  jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
  cues.configure({ screenReaderOn: true, screenReaderVoice: true });
  cues.say({ id: 'align.reader', category: 'framing', text: 'Move right', force: true });
  cues.configure({ isRecording: true });
  const ready = jest.fn();
  const waiting = waitForPreviewAudio().then(ready);
  finished({ announcement: 'Other', success: true });
  await jest.advanceTimersByTimeAsync(100);
  expect(ready).not.toHaveBeenCalled();
  finished({ announcement: 'Move right', success: true });
  await jest.advanceTimersByTimeAsync(READER_SETTLE_MS - 101);
  expect(ready).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await waiting;
  expect(remove).toHaveBeenCalledTimes(1);
});

it('does not silently proceed if the speech synthesizer never acknowledges stop', async () => {
  jest.mocked(Speech.stop).mockReturnValueOnce(new Promise(() => {}));
  const waiting = expect(waitForPreviewAudio()).rejects.toThrow('Speech did not stop');
  await jest.advanceTimersByTimeAsync(2000);
  await waiting;
});
