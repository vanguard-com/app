import type { Movements } from './faceLandmarker';
import { FEEDBACK } from './config';

type Look = 'angry' | 'disgusted' | 'scared' | 'sad' | 'surprised';
type Movement = Exclude<keyof Movements, Look | 'happy'>;
export type Expression = Movement | Look | 'laugh';

// Set on 916 public photos of faces with human labels. See docs/DECISIONS.md for the results.
const MOVEMENTS: Record<Movement, number> = {
  wide: 0.15,
  squint: 0.62,
  browsDown: 0.6,
  browsUp: 0.7,
  frown: 0.12,
  jaw: 0.35,
  smile: 0.6,
  half: 0.22,
};
/** [enough on any face, enough when it clearly rises above how this face usually looks] */
const LOOKS: Record<Look, readonly [number, number]> = {
  surprised: [0.25, 0.2],
  angry: [0.5, 0.4],
  sad: [0.65, 0.55],
  scared: [0.45, 0.4],
  disgusted: [0.1, 0.08],
};
const RISE = 0.15;
const USUAL_SAMPLES = 10,
  USUAL_MS = 15_000;
const names = Object.keys(LOOKS) as Look[];

/**
 * Scores measure visible movement and appearance, never how someone feels.
 * `neutral` is a face the user calibrated. `usual` is a slow average of the same face.
 */
export function strongestMovement(
  values: Movements,
  neutral: Movements | null,
  smiling: boolean | null,
  usual: Movements | null = null,
): Expression | undefined {
  const strong = (key: Movement) =>
    values[key] >= Math.max(MOVEMENTS[key], neutral ? neutral[key] + 0.16 : 0);
  // A broad smile also lifts cheeks, narrows eyes and can pull brows down, so it comes first.
  if (strong('smile')) return values.jaw >= 0.25 ? 'laugh' : 'smile';
  if (values.happy < 0.6) {
    let best: Look | undefined,
      most = 1;
    for (const look of names) {
      const value = values[look],
        [any, risen] = LOOKS[look],
        resting = neutral ?? usual;
      const rose = resting !== null && value >= resting[look] + RISE;
      if (neutral && !rose) continue;
      const match = value / (rose ? risen : any);
      if (match >= most) {
        best = look;
        most = match;
      }
    }
    if (best) return best;
    const lifted = !neutral || values.browsUp >= neutral.browsUp + 0.16;
    if (lifted && values.browsUp >= 0.5 && (values.jaw >= 0.25 || values.wide >= 0.1))
      return 'surprised';
  }
  if (smiling) return 'smile';
  for (const key of ['wide', 'frown', 'browsDown', 'browsUp', 'jaw', 'squint', 'half'] as const)
    if (strong(key)) return key;
  return undefined;
}

/** Keep a short rolling average in memory. Never pool observations from different faces. */
export class MovementTracker {
  private samples: Movements[] = [];
  private usual: Movements | null = null;
  private usualCount = 0;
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
    this.baseline = this.usual = null;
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
    // Another person, or the same one under a new ID, needs a resting face of their own.
    if (id !== this.lastId || at <= this.lastAt) this.baseline = this.usual = null;
    if (id !== this.lastId || at - this.lastAt > FEEDBACK.staleMs || at <= this.lastAt) {
      this.samples = [];
      this.calibration = [];
    }
    if (!values) {
      this.samples = [];
      this.calibration = [];
      return undefined;
    }
    const usual = this.usualCount >= USUAL_SAMPLES ? this.usual : null;
    this.learn(values, at - this.lastAt);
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
    return strongestMovement(mean(this.samples), this.baseline, smiling, usual);
  }
  /** A slow average, so holding a look for a few seconds hardly moves it. */
  private learn(values: Movements, elapsed: number) {
    if (!this.usual) this.usualCount = 0;
    this.usualCount++;
    // The first readings count equally. After that each one counts for the time it covers.
    const share =
      this.usualCount <= USUAL_SAMPLES
        ? 1 / this.usualCount
        : Math.min(elapsed, FEEDBACK.staleMs) / USUAL_MS;
    const next = { ...values };
    if (this.usual)
      for (const key of Object.keys(values) as (keyof Movements)[])
        next[key] = this.usual[key] + share * (values[key] - this.usual[key]);
    this.usual = next;
  }
}

function mean(samples: Movements[]) {
  const result = { ...samples[0] };
  for (const key of Object.keys(result) as (keyof Movements)[])
    result[key] = samples.reduce((sum, item) => sum + item[key], 0) / samples.length;
  return result;
}
