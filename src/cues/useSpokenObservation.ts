import { useEffect, useRef } from 'react';
import { cues } from '@/cues';

// `settle` lets the detector agree with itself. `latest` is the longest a changing reading may put
// speech off, because a list that shifts on every check would otherwise never be read. `gap` is the
// rest between 2 different readings.
const TIMING = {
  background: { settle: 700, latest: 1500, gap: 6000 },
  feedback: { settle: 500, latest: 1000, gap: 0 },
} as const;

// Leave the engine in charge of speech spacing, screen reader routing and the quiet-recording policy.
export function useSpokenObservation(category: 'background' | 'feedback', text: string | null) {
  const waitingSince = useRef<number | null>(null);
  const saidAt = useRef(-Infinity);
  const said = useRef<string | null>(null);
  const silent = text === null;
  useEffect(() => {
    if (text === null) return;
    if (text === said.current) {
      waitingSince.current = null;
      return;
    }
    const now = Date.now(),
      { settle, latest, gap } = TIMING[category];
    waitingSince.current ??= now;
    const at = Math.max(
      Math.min(now + settle, waitingSince.current + latest),
      saidAt.current + gap,
    );
    const timer = setTimeout(
      () => {
        waitingSince.current = null;
        saidAt.current = Date.now();
        said.current = text;
        cues.say({
          id: category + '.observation',
          category,
          text,
          maxWaitMs: 6500,
          silentUntilChange: true,
        });
      },
      Math.max(0, at - now),
    );
    return () => clearTimeout(timer);
  }, [category, text]);
  // A change never cuts off the sentence being read. Leaving the mode does.
  useEffect(() => {
    if (silent) return;
    return () => {
      waitingSince.current = null;
      saidAt.current = -Infinity;
      said.current = null;
      cues.clearIds([category + '.observation']);
    };
  }, [category, silent]);
}
