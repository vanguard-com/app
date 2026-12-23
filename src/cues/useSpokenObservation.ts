import { useEffect } from 'react';
import { cues } from '@/cues';

// Give the detector time to settle. Leave the engine in charge of speech spacing,
// screen reader routing and the quiet-recording policy.
export function useSpokenObservation(category: 'background' | 'feedback', text: string | null) {
  useEffect(() => {
    if (!text) return;
    const id = category + '.observation';
    const timer = setTimeout(
      () => {
        cues.say({ id, category, text, maxWaitMs: 6500, silentUntilChange: true });
      },
      category === 'background' ? 1500 : 1000,
    );
    return () => {
      clearTimeout(timer);
      cues.clearIds([id]);
    };
  }, [category, text]);
}
