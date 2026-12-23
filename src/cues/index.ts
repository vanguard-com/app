import { announceCue, waitForCueAnnouncements } from '@/utils/announce';

import { playEarcon, playTone, stopTones } from './channels/audio';
import { playHaptic } from './channels/haptics';
import { expoSpeechAdapter, waitForSpeechStop } from './channels/speech';
import { refreshEarphones } from './audioRoute';
import { CueEngine } from './engine';

export type { Cue, CueCategory, Earcon } from './types';
export { CueEngine } from './engine';

/** The app wide cue engine. Every feature speaks through this, never directly. */
export const cues = new CueEngine({
  speech: expoSpeechAdapter,
  announce: announceCue,
  stopTones,
  playEarcon,
  playHaptic,
  playTone,
});

/** Long enough for “Stop, button, double tap to activate” after the sound choice closes. */
export const READER_SETTLE_MS = 2500;

/** The microphone may be ready before the speech synthesizer and VoiceOver finish. */
export async function waitForPreviewAudio(): Promise<void> {
  // Focus and button-state speech from the OS has no reliable completion event.
  // Give it a head start, without muting assistive technology or the user's microphone.
  const { screenReaderOn, earphonesConnected } = cues.getState();
  refreshEarphones();
  const settle =
    screenReaderOn && !earphonesConnected
      ? new Promise<void>((resolve) => setTimeout(resolve, READER_SETTLE_MS))
      : undefined;
  await Promise.all([waitForSpeechStop(), waitForCueAnnouncements(), settle]);
}

/**
 * Speak a system message and resolve when it has finished (or after a safety timeout), e.g. to
 * explain a permission before the system dialog appears.
 */
export function speakAndWait(
  text: string,
  id = `wait.${text}`,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      resolve();
    };
    const abort = () => {
      cues.clearIds([id]);
      finish();
    };
    if (signal?.aborted) {
      finish();
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
    cues.say({ id, category: 'system', text, onFinished: finish });
    if (!done) timer = setTimeout(finish, Math.max(4000, text.length * 120));
  });
}
