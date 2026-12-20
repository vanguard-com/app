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
    act(() => jest.advanceTimersByTime(500));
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
