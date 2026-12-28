import { useEffect, useRef, useState } from 'react';

import type { GuidanceMode } from '@/store/sessionStore';

/** Each change rebuilds the camera session, so quick taps must not queue one rebuild per tap. */
export const MODE_GAP_MS = 1000;

/** Follows the chosen mode, at most once per gap. A single tap is followed at once. */
export function useSettledMode(mode: GuidanceMode): GuidanceMode {
  const [settled, setSettled] = useState(mode);
  const changedAt = useRef(-Infinity);
  useEffect(() => {
    if (mode === settled) return;
    const timer = setTimeout(
      () => {
        changedAt.current = Date.now();
        setSettled(mode);
      },
      Math.max(0, changedAt.current + MODE_GAP_MS - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [mode, settled]);
  return settled;
}
