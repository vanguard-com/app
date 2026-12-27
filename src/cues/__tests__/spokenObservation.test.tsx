import { act, renderHook } from '@testing-library/react-native';
import { cues } from '@/cues';
import { useSpokenObservation } from '../useSpokenObservation';
jest.mock('@/cues', () => ({ cues: { say: jest.fn(), clearIds: jest.fn() } }));
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());
it.each(['feedback', 'background'] as const)(
  'speaks only stable %s results and cancels stale ones',
  (category) => {
    const { rerender, unmount } = renderHook(
      ({ text }: { text: string | null }) => useSpokenObservation(category, text),
      { initialProps: { text: 'old' as string | null } },
    );
    act(() => jest.advanceTimersByTime(400));
    rerender({ text: 'current' });
    act(() => jest.advanceTimersByTime(7000));
    expect(cues.say).toHaveBeenCalledTimes(1);
    expect(cues.say).toHaveBeenCalledWith(expect.objectContaining({ text: 'current', category }));
    rerender({ text: 'next' });
    rerender({ text: null });
    act(() => jest.advanceTimersByTime(2000));
    expect(cues.say).toHaveBeenCalledTimes(1);
    expect(cues.clearIds).toHaveBeenCalledWith([category + '.observation']);
    unmount();
  },
);
it('reads a list that changes on every check, without cutting off the one being read', () => {
  const { rerender, unmount } = renderHook(
    ({ text }: { text: string | null }) => useSpokenObservation('background', text),
    { initialProps: { text: 'list 0' as string | null } },
  );
  for (let i = 1; i <= 4; i++) {
    act(() => jest.advanceTimersByTime(500));
    rerender({ text: 'list ' + i });
  }
  expect(cues.say).toHaveBeenCalledTimes(1);
  expect(cues.clearIds).not.toHaveBeenCalled();
  // Then it rests for 6 seconds and reads the latest.
  act(() => jest.advanceTimersByTime(5000));
  expect(cues.say).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(1000));
  expect(cues.say).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'list 4' }));
  unmount();
  expect(cues.clearIds).toHaveBeenCalledWith(['background.observation']);
});
