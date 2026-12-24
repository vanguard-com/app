export interface GuideTone {
  /** Hz */
  frequency: number;
  /** -1 = left ear, +1 = right ear. Only a bonus: most users listen on the phone speaker. */
  pan: number;
  /** Seconds per beep. */
  durationS: number;
  beeps?: number;
}

/** Silence between the beeps of one signal, in seconds. */
export const BEEP_GAP_S = 0.07;

/**
 * Which way to move the phone. Each signal must be clear from a phone speaker, so the number of
 * beeps and the pitch carry the meaning. Small speakers lose notes much below 400 Hz.
 */
export const GUIDE_TONES = {
  left: { frequency: 740, pan: -1, durationS: 0.12, beeps: 1 },
  right: { frequency: 740, pan: 1, durationS: 0.08, beeps: 2 },
  up: { frequency: 1240, pan: 0, durationS: 0.12, beeps: 1 },
  down: { frequency: 440, pan: 0, durationS: 0.12, beeps: 1 },
  distance: { frequency: 740, pan: 0, durationS: 0.07, beeps: 3 },
} as const satisfies Record<string, GuideTone>;

export type GuideDirection = keyof typeof GUIDE_TONES;

/** Leaves a clear pause after the longest signal, so 1 and 2 beeps never run together. */
export const MIN_GUIDE_INTERVAL_MS = 600;
