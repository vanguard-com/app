import { defaultShot, type Composition } from '@/features/framing/composition';
import { analyseBox, validBox, type Box } from '@/features/framing/model';
import type { LightingResult } from '@/features/lighting/model';

export interface RecordingSummary {
  framingMeasuredMs: number;
  composition?: Composition;
  matchedPercent?: number | null;
  detectedPercent?: number | null;
  visibleAreaPercent?: number | null;
  inFramePercent: number | null;
  lightingMeasuredMs: number;
  goodLightingPercent: number | null;
  darkTailMs: number;
}

/** Aggregate fresh observations only. A stalled detector never fills the rest of a recording. */
class TimedMetric<T> {
  private previous: { value: T; at: number } | null = null;
  measuredMs = 0;
  goodMs = 0;
  tailMs = 0;
  constructor(
    private readonly maxGapMs: number,
    private readonly score: (value: T) => number,
    private readonly isTail: (value: T) => boolean = () => false,
  ) {}
  sample(value: T | null, at: number) {
    if (!Number.isFinite(at) || (this.previous && at < this.previous.at)) return;
    this.advance(at);
    this.previous = value === null ? null : { value, at };
    if (value === null || !this.isTail(value)) this.tailMs = 0;
  }
  finish(at: number) {
    this.advance(at);
    this.previous = null;
  }
  private advance(at: number) {
    if (!this.previous) return;
    const ms = at - this.previous.at;
    if (ms < 0 || ms > this.maxGapMs) {
      this.tailMs = 0;
      return;
    }
    this.measuredMs += ms;
    this.goodMs += this.score(this.previous.value) * ms;
    this.tailMs = this.isTail(this.previous.value) ? this.tailMs + ms : 0;
  }
  get percent() {
    return this.measuredMs ? Math.round((100 * this.goodMs) / this.measuredMs) : null;
  }
}

export function fullyInFrame(box: Box | null): boolean {
  return (
    !!box &&
    [box.x, box.y, box.width, box.height].every(Number.isFinite) &&
    box.width > 0 &&
    box.height > 0 &&
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.width <= 1 &&
    box.y + box.height <= 1
  );
}

// Average visible fraction of the detected rectangle during face detections only.
// Use the preview geometry, including portions that extend beyond the preview.
function visibleFraction({ x, y, width, height }: Box) {
  const overlap = (start: number, length: number) =>
    Math.max(0, Math.min(1, Math.min(1, start + length) - Math.max(0, start)) / length);
  return Math.min(1, overlap(x, width) * overlap(y, height));
}

export class RecordingStats {
  private visibleArea = new TimedMetric<Box>(1000, visibleFraction);
  private framing = new TimedMetric<boolean>(1000, Number);
  private matched = new TimedMetric<boolean>(1000, Number);
  private detected = new TimedMetric<boolean>(1000, Number);
  constructor(
    private readonly composition: Composition = defaultShot,
    private readonly safeZone = 0.8,
    private readonly startedAt = -Infinity,
  ) {}
  private lighting = new TimedMetric<LightingResult['state']>(
    1500,
    (v) => Number(v === 'good'),
    (v) => v === 'dark',
  );
  sampleFraming(box: Box | null, at: number) {
    if (at < this.startedAt) return;
    const valid = box && validBox(box) ? box : null;
    this.visibleArea.sample(valid, at);
    this.framing.sample(fullyInFrame(valid), at);
    this.detected.sample(!!valid, at);
    this.matched.sample(
      analyseBox(valid, false, this.safeZone, false, this.composition).state === 'good',
      at,
    );
  }
  sampleLighting(value: LightingResult, at: number) {
    if (at < this.startedAt) return;
    this.lighting.sample(
      value.face === null || ['waiting', 'unavailable', 'needsFace'].includes(value.state)
        ? null
        : value.state,
      at,
    );
  }
  finish(at: number): RecordingSummary {
    this.framing.finish(at);
    this.matched.finish(at);
    this.visibleArea.finish(at);
    this.detected.finish(at);
    this.lighting.finish(at);
    return {
      composition: this.composition,
      matchedPercent: this.matched.percent,
      detectedPercent: this.detected.percent,
      visibleAreaPercent: this.visibleArea.percent,
      framingMeasuredMs: this.framing.measuredMs,
      inFramePercent: this.framing.percent,
      lightingMeasuredMs: this.lighting.measuredMs,
      goodLightingPercent: this.lighting.percent,
      darkTailMs: this.lighting.tailMs,
    };
  }
}
