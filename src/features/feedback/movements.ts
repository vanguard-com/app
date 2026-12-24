import type { Movements } from './faceLandmarker';
import { FEEDBACK } from './config';

export type Expression =
  Exclude<keyof Movements, 'innerUp' | 'stretch'> | 'angry' | 'surprised' | 'sad' | 'scared';
const thresholds: Movements = {
  wide: 0.35,
  squint: 0.62,
  browsDown: 0.56,
  browsUp: 0.55,
  frown: 0.38,
  jaw: 0.4,
  smile: 0.6,
  // Only used together with other movements, never described alone.
  innerUp: 0.45,
  stretch: 0.35,
};
const keys = Object.keys(thresholds) as (keyof Movements)[];

// Scores measure visible movement. Several can be high for the same gesture.
export function strongestMovement(
  values: Movements,
  neutral: Movements | null,
  smiling: boolean | null,
): Expression | undefined {
  const strong = (key: keyof Movements) =>
    values[key] >= Math.max(thresholds[key], neutral ? neutral[key] + 0.16 : 0);
  // Looks need two matching movements. They describe appearance, never how someone feels.
  if (!strong('smile') && !smiling) {
    if (strong('browsDown') && (strong('frown') || strong('wide'))) return 'angry';
    // Tense, stretched lips separate scared from surprised.
    if (strong('browsUp') && strong('wide') && strong('stretch')) return 'scared';
    if (strong('browsUp') && (strong('wide') || strong('jaw'))) return 'surprised';
    if (strong('innerUp') && strong('frown')) return 'sad';
  }
  if (strong('wide')) return 'wide';
  // A broad smile also lifts cheeks, narrows eyes and can pull brows down.
  if (strong('smile') || smiling) return 'smile';
  if (strong('frown')) return 'frown';
  if (strong('browsDown')) return 'browsDown';
  if (strong('browsUp')) return 'browsUp';
  if (strong('squint')) return 'squint';
  if (strong('jaw')) return 'jaw';
  return undefined;
}

/** Keep a short rolling average in memory. Never pool observations from different faces. */
export class MovementTracker {
  private samples: Movements[] = [];
  private lastId: number | undefined;
  private lastAt = -Infinity;
  private baseline: Movements | null = null;
  private start: number | null = null;
  private calibration: Movements[] = [];
  get calibrating() {
    return this.start !== null;
  }
  begin(now: number) {
    this.start = now;
    this.calibration = [];
  }
  cancel() {
    this.start = null;
    this.calibration = [];
  }
  reset() {
    this.cancel();
    this.baseline = null;
    this.lastId = undefined;
    this.lastAt = -Infinity;
    this.samples = [];
  }
  update(
    values: Movements | undefined,
    id: number | undefined,
    at: number,
    smiling: boolean | null,
  ): Expression | undefined {
    if (id !== this.lastId || at - this.lastAt > FEEDBACK.staleMs || at <= this.lastAt) {
      this.samples = [];
      this.calibration = [];
      this.baseline = null;
    }
    if (!values) {
      this.samples = [];
      this.calibration = [];
      return undefined;
    }
    this.lastAt = at;
    this.lastId = id;
    if (this.start !== null) {
      // Allow time to hear the instruction and relax before measuring.
      if (at - this.start < 1500) return undefined;
      this.calibration.push(values);
      if (this.calibration.length >= 8) {
        this.baseline = mean(this.calibration);
        this.cancel();
        this.samples = [];
      }
      return undefined;
    }
    this.samples.push(values);
    if (this.samples.length > 3) this.samples.shift();
    if (this.samples.length < 2) return undefined;
    return strongestMovement(mean(this.samples), this.baseline, smiling);
  }
}

function mean(samples: Movements[]) {
  const result = { ...samples[0] };
  for (const key of keys)
    result[key] = samples.reduce((sum, item) => sum + item[key], 0) / samples.length;
  return result;
}
