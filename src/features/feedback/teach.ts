import type { Movements } from './faceLandmarker';

/** Looks a user can teach, in the order they are asked for. */
export const TEACH_LOOKS = ['sad', 'scared', 'angry', 'surprised'] as const;
export type TaughtLook = (typeof TEACH_LOOKS)[number];
export type TeachStep = 'relax' | TaughtLook;

/**
 * 52 movement scores, 7 look scores, then scared and sad from the emotions model. Numbers only: no
 * picture and no face shape. A face taught before the emotions model was added must be taught again.
 */
export const SIGNATURE_LENGTH = 61;
/** Disgusted from the emotions model follows. It is not compared, and a face taught before it stays valid. */
const DISGUSTED = SIGNATURE_LENGTH;
/** Brings the looks model's low disgusted scores to the scale of the emotions model: 0.08 there is 0.6 here. */
const DISGUST_SCALE = 7.5;
export interface TaughtFace {
  rest: number[];
  looks: Partial<Record<TaughtLook, number[]>>;
}
export interface TeachResult {
  face: TaughtFace;
  learned: TaughtLook[];
  unclear: TaughtLook[];
}

const SAMPLES = 10;
/** Time to form the face after the instruction ends. */
const PREPARE_MS = 800;
// Starting values. A look must move the scores by this much, and by more than the face wobbles.
const MIN_CHANGE = 0.25,
  WOBBLES = 3;
// Blinks and gaze change all the time and say nothing about a look. Score 0 is unused.
const COMPARED = Array.from({ length: SIGNATURE_LENGTH }, (_, i) => i).filter(
  (i) => i !== 0 && (i < 9 || i > 18),
);

export function distance(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (const i of COMPARED) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}
export function average(samples: readonly (readonly number[])[]): number[] {
  return samples[0].map((_, i) => samples.reduce((sum, s) => sum + s[i], 0) / samples.length);
}
const wobble = (samples: readonly number[][], centre: number[]) =>
  Math.sqrt(samples.reduce((sum, s) => sum + distance(s, centre) ** 2, 0) / samples.length);

/** Stored data can be damaged or come from another version, so never trust its shape. */
export function validFace(face: TaughtFace | null | undefined): face is TaughtFace {
  const valid = (s: unknown) =>
    Array.isArray(s) &&
    (s.length === SIGNATURE_LENGTH || s.length === SIGNATURE_LENGTH + 1) &&
    s.every(Number.isFinite);
  return !!face && valid(face.rest) && !!face.looks && Object.values(face.looks).every(valid);
}

export function movementsFrom(s: readonly number[]): Movements {
  'worklet';
  // Paired movements require evidence on both sides.
  return {
    wide: Math.min(s[21], s[22]),
    squint: Math.min(s[19], s[20]),
    browsDown: Math.min(s[1], s[2]),
    browsUp: Math.max(s[3], Math.min(s[4], s[5])),
    frown: Math.min(s[30], s[31]),
    jaw: s[25],
    smile: Math.min(s[44], s[45]),
    half: Math.abs(s[44] - s[45]),
    angry: s[52],
    disgusted: Math.max(s[53] * DISGUST_SCALE, s[DISGUSTED] ?? 0),
    scared: s[59],
    happy: s[55],
    sad: s[60],
    surprised: s[57],
  };
}

/** The taught look this face clearly matches, or undefined when it is closer to rest or unsure. */
export function matchTaught(face: TaughtFace, now: readonly number[]): TaughtLook | undefined {
  const fromRest = distance(now, face.rest);
  const near = TEACH_LOOKS.flatMap((look) => {
    const taught = face.looks[look];
    return taught ? [{ look, away: distance(now, taught) }] : [];
  }).sort((a, b) => a.away - b.away);
  if (!near.length || near[0].away > fromRest * 0.6) return undefined;
  if (near[1] && near[0].away > near[1].away * 0.8) return undefined;
  return near[0].look;
}

/** Walks through a relaxed face and each look, and keeps only looks it could tell apart. */
export class Teacher {
  private step = 0;
  private from = Infinity;
  private samples: number[][] = [];
  private retried = false;
  private rest: number[] = [];
  private noise = 0;
  private looks: Partial<Record<TaughtLook, number[]>> = {};
  get current(): TeachStep {
    return this.step === 0 ? 'relax' : TEACH_LOOKS[this.step - 1];
  }
  /** Call when the instruction has been spoken. */
  listen(now: number) {
    if (this.from === Infinity) this.from = now + PREPARE_MS;
  }
  add(signature: number[] | undefined, at: number): 'next' | 'retry' | TeachResult | null {
    if (!signature || at < this.from) return null;
    this.samples.push(signature);
    if (this.samples.length < SAMPLES) return null;
    const samples = this.samples,
      centre = average(samples),
      spread = wobble(samples, centre);
    this.samples = [];
    this.from = Infinity;
    if (this.step === 0) {
      this.rest = centre;
      this.noise = spread;
    } else {
      const clear =
        distance(centre, this.rest) >= Math.max(MIN_CHANGE, WOBBLES * Math.max(spread, this.noise));
      if (!clear && !this.retried) {
        this.retried = true;
        return 'retry';
      }
      if (clear) {
        this.looks[TEACH_LOOKS[this.step - 1]] = centre;
        this.noise = Math.max(this.noise, spread);
      }
    }
    this.retried = false;
    if (++this.step <= TEACH_LOOKS.length) return 'next';
    return this.finish();
  }
  private finish(): TeachResult {
    const learned: TaughtLook[] = [];
    const apart = Math.max(MIN_CHANGE, WOBBLES * this.noise) * 0.8;
    // Of 2 looks that came out the same, keep the first.
    for (const look of TEACH_LOOKS) {
      const mine = this.looks[look];
      if (mine && learned.every((other) => distance(mine, this.looks[other]!) >= apart))
        learned.push(look);
    }
    return {
      face: {
        rest: this.rest,
        looks: Object.fromEntries(learned.map((look) => [look, this.looks[look]!])),
      },
      learned,
      unclear: TEACH_LOOKS.filter((look) => !learned.includes(look)),
    };
  }
}
