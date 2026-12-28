import type { Movements } from './faceLandmarker';
import { FEEDBACK } from './config';
import { average, matchTaught, movementsFrom, type TaughtFace } from './teach';

type Look = 'angry' | 'disgusted' | 'scared' | 'sad' | 'surprised';
type Movement = Exclude<keyof Movements, Look | 'happy'>;
export type Expression = Movement | Look | 'laugh';
/** One expression, or 2 looks llumi cannot tell apart. */
export type Named = Expression | `${Look}|${Look}`;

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
  surprised: [0.69, 0.62],
  angry: [0.4, 0.25],
  sad: [0.45, 0.2],
  scared: [0.4, 0.22],
  disgusted: [0.6, 0.6],
};
const RISE = 0.15;
const USUAL_SAMPLES = 10,
  USUAL_MS = 15_000;
const names = Object.keys(LOOKS) as Look[];

/**
 * Scores measure visible movement and appearance, never how someone feels.
 * `neutral` is the relaxed face the user taught. `usual` is a slow average of the same face.
 * `taught` is a look this user taught that the face matches now.
 */
export function strongestMovement(
  values: Movements,
  neutral: Movements | null,
  smiling: boolean | null,
  usual: Movements | null = null,
  taught?: Expression,
): Named | undefined {
  const strong = (key: Movement) =>
    values[key] >= Math.max(MOVEMENTS[key], neutral ? neutral[key] + 0.16 : 0);
  // A broad smile also lifts cheeks, narrows eyes and can pull brows down, so it comes first.
  // Crying stretches the mouth like a smile, so a clearly sad face with no sign of happy is not one.
  const crying = values.sad >= 0.6 && values.happy < 0.2;
  if (strong('smile') && !crying) return values.jaw >= 0.25 ? 'laugh' : 'smile';
  if (taught) return taught;
  if (values.happy < 0.6) {
    let best: Look | undefined,
      most = 1;
    const enough: Look[] = [];
    for (const look of names) {
      const value = values[look],
        [any, risen] = LOOKS[look],
        resting = neutral ?? usual;
      const rose = resting !== null && value >= resting[look] + RISE;
      if (neutral && !rose) continue;
      const match = value / (rose ? risen : any);
      if (match >= 1) enough.push(look);
      if (match >= most) {
        best = look;
        most = match;
      }
    }
    // Wide eyes and raised brows fit both, so say both when both have enough.
    if (
      (best === 'surprised' || best === 'scared') &&
      enough.includes('surprised') &&
      enough.includes('scared')
    )
      return 'surprised|scared';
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

const READINGS = 5,
  AGREE = 3;
/** Holds one answer steady, so a single odd reading neither shows nor hides an expression. */
export class Settler {
  private recent: (Named | undefined)[] = [];
  private shown: Named | undefined;
  reset() {
    this.recent = [];
    this.shown = undefined;
  }
  update(now: Named | undefined): Named | undefined {
    this.recent.push(now);
    if (this.recent.length > READINGS) this.recent.shift();
    const times = (name: Named | undefined) => this.recent.filter((r) => r === name).length;
    const agreed = this.recent.find((name) => times(name) >= AGREE);
    if (agreed || times(undefined) >= AGREE) return (this.shown = agreed);
    // The answer keeps switching between 2 looks, so name both.
    const looks = names.filter((look) => times(look) >= 2);
    if (looks.length === 2) return (this.shown = `${looks[0]}|${looks[1]}`);
    // Without agreement, the last answer stays only while recent readings still support it.
    if (!this.shown?.split('|').some((look) => times(look as Named) >= 2)) this.shown = undefined;
    return this.shown;
  }
}

/** Keep a short rolling average in memory. Never pool observations from different faces. */
export class MovementTracker {
  private samples: Movements[] = [];
  private signatures: number[][] = [];
  private settler = new Settler();
  private usual: Movements | null = null;
  private usualCount = 0;
  private lastId: number | undefined;
  private lastAt = -Infinity;
  reset() {
    this.usual = null;
    this.lastId = undefined;
    this.lastAt = -Infinity;
    this.samples = [];
    this.signatures = [];
    this.settler.reset();
  }
  update(
    values: Movements | undefined,
    id: number | undefined,
    at: number,
    smiling: boolean | null,
    signature?: number[],
    taught: TaughtFace | null = null,
  ): Named | undefined {
    // Another person, or the same one under a new ID, needs a usual face of their own.
    if (id !== this.lastId || at <= this.lastAt) this.usual = null;
    if (id !== this.lastId || at - this.lastAt > FEEDBACK.staleMs || at <= this.lastAt || !values) {
      this.samples = [];
      this.signatures = [];
      this.settler.reset();
    }
    if (!values) return undefined;
    const usual = this.usualCount >= USUAL_SAMPLES ? this.usual : null;
    this.learn(values, at - this.lastAt);
    this.lastAt = at;
    this.lastId = id;
    this.samples.push(values);
    if (this.samples.length > 3) this.samples.shift();
    if (signature) this.signatures.push(signature);
    if (this.signatures.length > 3) this.signatures.shift();
    if (this.samples.length < 2) return undefined;
    return this.settler.update(
      strongestMovement(
        mean(this.samples),
        taught && movementsFrom(taught.rest),
        smiling,
        usual,
        taught && this.signatures.length
          ? matchTaught(taught, average(this.signatures))
          : undefined,
      ),
    );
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
