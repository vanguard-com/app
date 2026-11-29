import { useCallback, useEffect, useRef } from 'react';
import { useIsFocused } from 'expo-router';
import { cues } from '@/cues';
import { useAppActive } from '@/hooks/useAppActive';
import { useScreenReaderEnabled } from '@/utils/accessibility';

/**
 * Wait for navigation setup, and never finish an old lesson on another screen. With VoiceOver or
 * TalkBack on, the page is not read aloud automatically: the screen reader already reads it, and
 * two voices at once are hard to follow. Listen again still works.
 */
export function useNarration(id: string, text: string, automatic = true) {
  const focused = useIsFocused();
  const active = useAppActive();
  const reader = useScreenReaderEnabled();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const replay = useCallback(() => {
    clearTimeout(timer.current);
    if (focused && active) cues.say({ id, category: 'system', text, force: true });
  }, [focused, active, id, text]);
  const stop = useCallback(() => {
    clearTimeout(timer.current);
    cues.clearIds([id]);
  }, [id]);
  useEffect(() => {
    if (!focused || !active || !automatic || reader) return;
    timer.current = setTimeout(replay, 700);
    return () => {
      stop();
    };
  }, [focused, active, replay, stop, automatic, reader]);
  return { replay, stop };
}
