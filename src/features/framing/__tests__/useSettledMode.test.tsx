import { act, renderHook } from '@testing-library/react-native';
import type { GuidanceMode } from '@/store/sessionStore';
import { MODE_GAP_MS, useSettledMode } from '../useSettledMode';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
it('follows one tap at once, and only the last of many quick taps', () => {
  const seen: GuidanceMode[] = [];
  const { result, rerender } = renderHook(
    ({ mode }: { mode: GuidanceMode }) => {
      const settled = useSettledMode(mode);
      if (seen.at(-1) !== settled) seen.push(settled);
      return settled;
    },
    { initialProps: { mode: 'framing' } },
  );
  const tap = (mode: GuidanceMode) => {
    rerender({ mode });
    act(() => {
      jest.advanceTimersByTime(60);
    });
  };
  tap('lighting');
  expect(result.current).toBe('lighting');
  for (const mode of [
    'feedback',
    'background',
    'framing',
    'feedback',
    'lighting',
    'background',
  ] as const)
    tap(mode);
  expect(result.current).toBe('lighting');
  act(() => {
    jest.advanceTimersByTime(MODE_GAP_MS);
  });
  expect(result.current).toBe('background');
  expect(seen).toEqual(['framing', 'lighting', 'background']);
});
