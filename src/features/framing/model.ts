import { MIN_GUIDE_INTERVAL_MS } from '@/cues/guideTones';
import { defaultShot, type Composition } from './composition';
/** Pure framing logic. All boxes use normalized, visible-preview coordinates, without clamping. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Target {
  box: Box;
  id?: number;
}
export type Direction = 'left' | 'right' | 'up' | 'down';
export type FramingState =
  'searching' | 'unavailable' | 'good' | 'left' | 'right' | 'up' | 'down' | 'back' | 'closer';
export interface Framing {
  state: FramingState;
  status: 'good' | 'adjust' | 'problem';
  edges: ('left' | 'right' | 'top' | 'bottom')[];
  pan: number;
  intervalMs: number;
  box: Box | null;
  /** Where to move the phone after the face leaves the picture. */
  lastSeen?: Direction;
  /** The camera has only just started looking, so no face yet means nothing. */
  looking?: boolean;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const LOST_MS = 1000;
export const SETTLE_MS = 250;
/** A face that keeps moving never settles. Follow it after this long. */
export const UNSETTLED_MS = 600;
/** A remembered exit goes stale: people and phones keep moving. */
export const LAST_SEEN_MS = 8000;

/**
 * The detector's box stops short of the hair and chin, so a face looks cut off before its box touches
 * the edge of the picture. These margins, in box sizes, cover the rest. Its sides already hold the ears.
 */
const EAR = 0.03,
  FOREHEAD = 0.08,
  CHIN = 0.03,
  CUT = 0.005;
/**
 * Largest face, in picture widths and heights, that still fits. A selfie at arm's length on a tall phone
 * already fills 3 quarters of the width.
 */
const ROOMY_WIDTH = 0.88,
  ROOMY_HEIGHT = 0.8,
  /** Room to move sideways that a wide face always keeps, taken from its margin. */
  SIDE_ROOM = 0.08,
  /** A big face this close to the middle has nowhere better to go sideways. */
  MIDDLE = 0.05,
  /** Width beyond the safe zone setting before a face is too close. */
  EXTRA_WIDTH = 0.08,
  /** A face centre this far above or below the middle is leaving by the top or bottom. */
  LEAVING = 0.37,
  /** While its centre is this near the middle, enough of the face is in view sideways. */
  ENOUGH_SIDE = 0.4;

/** Mostly gone over the top or bottom, while most of its width is still in view. */
const leavingUpOrDown = (x: number, y: number) =>
  Math.abs(y - 0.5) >= LEAVING && Math.abs(x - 0.5) <= ENOUGH_SIDE;

export function validBox(b: Box): boolean {
  return [b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width > 0 && b.height > 0;
}

/** Transform all four corners; native converter handles rotation, mirroring and cover crop. */
export function previewBox(
  box: Box,
  size: { width: number; height: number },
  convert: (p: { x: number; y: number }) => { x: number; y: number },
): Box | null {
  if (!validBox(box) || size.width <= 0 || size.height <= 0) return null;
  const points = [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x, y: box.y + box.height },
    { x: box.x + box.width, y: box.y + box.height },
  ].map(convert);
  const xs = points.map((p) => p.x / size.width);
  const ys = points.map((p) => p.y / size.height);
  const result = {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
  return validBox(result) ? result : null;
}

export function analyseBox(
  box: Box | null,
  reverseHorizontal: boolean,
  safeZone = 0.8,
  wasGood = false,
  shot: Composition = defaultShot,
): Framing {
  const empty: Framing = {
    state: 'searching',
    status: 'adjust',
    edges: [],
    pan: 0,
    intervalMs: 900,
    box: null,
  };
  if (!box || !validBox(box)) return empty;
  const { x, y, width: w, height: h } = box;
  // Only an explicitly UNmirrored front preview needs reversal. Native auto-mirrored
  // front previews and rear previews both use the visible horizontal offset directly.
  const target = shot.position === 'left' ? 1 / 3 : shot.position === 'right' ? 2 / 3 : 0.5;
  const offset = x + w / 2 - target;

  const dy = y + h / 2 - 0.5;
  const edges: Framing['edges'] = [];
  if (x - w * EAR <= CUT) edges.push('left');
  if (x + w * (1 + EAR) >= 1 - CUT) edges.push('right');
  if (y - h * FOREHEAD <= CUT) edges.push('top');
  if (y + h * (1 + CHIN) >= 1 - CUT) edges.push('bottom');
  const cut = (side: Framing['edges'][number], other: Framing['edges'][number]) =>
    edges.includes(side) && !edges.includes(other);
  const margin = (1 - clamp(Number.isFinite(safeZone) ? safeZone : 0.8, 0.5, 0.95)) / 2;
  // Keep the desired face centre reachable when the safe margin clips a third.
  const side = Math.min(margin, Math.max(0, (1 - w) / 2 - SIDE_ROOM));
  const inset = Math.min(0.5, side + w / 2);
  const dx = (x + w / 2 - clamp(target, inset, 1 - inset)) * (reverseHorizontal ? -1 : 1);
  const tolerance = wasGood ? 0.02 : 0;
  const inside =
    x >= side - tolerance &&
    y >= margin - tolerance &&
    x + w <= 1 - side + tolerance &&
    y + h <= 1 - margin + tolerance;
  // A large face may fit a central shot but leave too little room for a third.
  const span = Math.max(w, h);
  const preferredMinimum = shot.size === 'close' ? 0.4 : shot.size === 'wide' ? 0.1 : 0.16;
  const maxSpan = shot.size === 'wide' ? 0.32 : 0.9;
  const band = 0.075;
  const positioned = shot.position === 'free' || Math.abs(offset) <= band + tolerance;
  const maxWidth = 2 * (Math.min(target, 1 - target) + band - margin);
  // A close-up must not ask for zoom beyond the largest feasible width.
  const minSpan = Math.min(preferredMinimum, maxWidth);
  const horizontal = Math.max(
    side - x,
    x + w - (1 - side),
    positioned ? 0 : Math.abs(offset) - band,
  );
  const sideways = (left: boolean) => (left !== reverseHorizontal ? 'left' : 'right');
  const crowded =
    shot.size !== 'close' && (w > ROOMY_WIDTH + tolerance || h > ROOMY_HEIGHT + tolerance);
  const leaving = leavingUpOrDown(x + w / 2, y + h / 2) && (y < margin || y + h > 1 - margin);
  // One order, always: a face mostly gone over the top or bottom, a cut side, a face too big to fit, a cut top or bottom, then distance, then
  // centring with sideways first. A big face cut on 1 side moves in until it is near the middle.
  // Otherwise someone who cannot see the picture never hears up or down before the side is in.
  let state: FramingState;
  if (crowded && Math.abs(x + w / 2 - 0.5) <= MIDDLE) state = 'back';
  else if (leaving) state = dy < 0 ? 'up' : 'down';
  else if (cut('left', 'right')) state = sideways(true);
  else if (cut('right', 'left')) state = sideways(false);
  else if (crowded) state = 'back';
  else if (cut('top', 'bottom')) state = 'up';
  else if (cut('bottom', 'top')) state = 'down';
  else if (
    span > maxSpan + tolerance ||
    h > 1 - 2 * margin ||
    w > Math.min(maxWidth, 1 - 2 * margin + EXTRA_WIDTH + tolerance)
  )
    state = 'back';
  else if (!inside || !positioned)
    state = horizontal > tolerance ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  else if (span < minSpan - tolerance) state = 'closer';
  else state = 'good';
  return {
    state,
    status: state === 'good' ? 'good' : edges.length ? 'problem' : 'adjust',
    edges,
    box,
    pan: state === 'left' ? -1 : state === 'right' ? 1 : 0,
    intervalMs: MIN_GUIDE_INTERVAL_MS + clamp(Math.hypot(dx, dy) / 0.7, 0, 1) * 600,
  };
}

/** The edge a face was leaving by, or null if it vanished mid-picture (e.g. a covered lens). */
export function exitDirection(box: Box | null, reverseHorizontal: boolean): Direction | null {
  if (!box || !validBox(box)) return null;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const left = box.x <= 0.05 || x < 0.25,
    right = box.x + box.width >= 0.95 || x > 0.75;
  const top = box.y <= 0.05 || y < 0.25,
    bottom = box.y + box.height >= 0.95 || y > 0.75;
  if (top !== bottom && leavingUpOrDown(x, y)) return top ? 'up' : 'down';
  // A big face can touch both sides. The side it hangs over further is where it went.
  const lean = x - 0.5;
  if (left !== right || (left && Math.abs(lean) > 0.05))
    return (left && right ? lean < 0 : left) !== reverseHorizontal ? 'left' : 'right';
  if (top !== bottom) return top ? 'up' : 'down';
  return null;
}

/** Track an ID rather than jumping to a bystander. Without IDs, require spatial continuity. */
export function chooseTarget(targets: Target[], previous: Target | null): Target | null {
  const valid = targets.filter((t) => validBox(t.box));
  if (!previous)
    return valid.sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)[0] ?? null;
  const distance = (t: Target) =>
    Math.hypot(
      t.box.x + t.box.width / 2 - previous.box.x - previous.box.width / 2,
      t.box.y + t.box.height / 2 - previous.box.y - previous.box.height / 2,
    );
  if (previous.id !== undefined) {
    const same = valid.find((t) => t.id === previous.id);
    if (same) return same;
    // The detector can give the same face a new ID. Accept only a face of similar size in the
    // same place, so a bystander is never followed.
    const ratio = (t: Target) => t.box.height / previous.box.height;
    return (
      valid
        .filter((t) => distance(t) < 0.12 && ratio(t) > 0.7 && ratio(t) < 1.4)
        .sort((a, b) => distance(a) - distance(b))[0] ?? null
    );
  }
  return (
    valid.filter((t) => distance(t) < 0.25).sort((a, b) => distance(a) - distance(b))[0] ?? null
  );
}

export function smoothBox(previous: Box | null, next: Box): Box {
  if (!previous) return next;
  const a = 0.4;
  return {
    x: previous.x + a * (next.x - previous.x),
    y: previous.y + a * (next.y - previous.y),
    width: previous.width + a * (next.width - previous.width),
    height: previous.height + a * (next.height - previous.height),
  };
}

/** Sustained states only; subject loss never reuses an old good result indefinitely. */
export class FramingTracker {
  private target: Target | null = null;
  // The review needs the current detection even while a guidance change is settling.
  observation: Box | null = null;
  private smoothed: Box | null = null;
  private lastSeen: number;
  private exit: Direction | null = null;
  private pending: FramingState = 'searching';
  private pendingSince: number;
  private unsettledSince: number | null = null;
  result: Framing = { ...analyseBox(null, false), looking: true };
  constructor(
    now: number,
    private rememberExit = true,
  ) {
    this.lastSeen = now;
    this.pendingSince = now;
  }
  /** True while a face is in view or only just missed, even if its guidance is still settling. */
  hasFace(now: number): boolean {
    return this.target !== null && now - this.lastSeen < LOST_MS;
  }
  update(
    targets: Target[],
    now: number,
    reverseHorizontal: boolean,
    safeZone: number,
    shot: Composition = defaultShot,
  ): Framing {
    const selected = chooseTarget(targets, this.target);
    this.observation = selected?.box ?? null;
    if (!selected) {
      // Keep the ID through brief dropouts, but never direct movement without evidence.
      if (this.result.state !== 'good') {
        this.pending = 'searching';
        this.result = analyseBox(null, false);
      }
      return this.tick(now);
    }
    this.lastSeen = now;
    this.target = selected;
    if (this.rememberExit) this.exit = exitDirection(selected.box, reverseHorizontal);
    this.smoothed = smoothBox(this.smoothed, selected.box);
    const raw = analyseBox(selected.box, reverseHorizontal, safeZone, false, shot);
    // Never smooth away a visible edge crossing.
    const filtered = analyseBox(
      this.smoothed,
      reverseHorizontal,
      safeZone,
      this.result.state === 'good',
      shot,
    );
    // Stop a stale sideways instruction immediately when the face crosses the target.
    const crossed =
      (filtered.pan !== 0 && raw.pan !== filtered.pan) ||
      ((filtered.state === 'up' || filtered.state === 'down') && raw.state !== filtered.state);
    if (crossed) this.smoothed = selected.box;
    const next = raw.edges.length || crossed ? raw : filtered;
    if (this.pending !== next.state) {
      this.pending = next.state;
      this.pendingSince = now;
    }
    if (this.result.state === next.state) this.unsettledSince = null;
    else this.unsettledSince ??= now;
    if (
      now - this.pendingSince >= SETTLE_MS ||
      (this.unsettledSince !== null && now - this.unsettledSince >= UNSETTLED_MS)
    ) {
      this.unsettledSince = null;
      this.result = next;
    } else if (this.result.state !== next.state)
      this.result = { ...next, state: 'searching', status: 'adjust', box: null };
    return this.result;
  }
  tick(now: number): Framing {
    if (now - this.lastSeen >= LOST_MS) {
      this.target = null;
      this.smoothed = null;
      this.pending = 'searching';
      this.pendingSince = now;
      this.unsettledSince = null;
      this.result = analyseBox(null, false);
      if (this.exit && now - this.lastSeen < LAST_SEEN_MS) this.result.lastSeen = this.exit;
    }
    return this.result;
  }
}

export interface ZoomLimits {
  min: number;
  max: number;
}
/** Small steps, sustained size error and a cooldown; never change zoom during recording. */
export class AutoZoom {
  private direction: 'in' | 'out' | null = null;
  private since = 0;
  private lastChange = -Infinity;
  update(
    result: Framing,
    now: number,
    zoom: number,
    limits: ZoomLimits,
    enabled: boolean,
    idle: boolean,
  ): number | null {
    const direction = result.state === 'back' ? 'out' : result.state === 'closer' ? 'in' : null;
    if (
      !enabled ||
      !idle ||
      !direction ||
      !Number.isFinite(zoom) ||
      limits.min <= 0 ||
      limits.max < limits.min
    ) {
      this.direction = null;
      return null;
    }
    if (direction !== this.direction) {
      this.direction = direction;
      this.since = now;
      return null;
    }
    if (now - this.since < 1200 || now - this.lastChange < 3000) return null;
    const next = clamp(
      zoom * (direction === 'out' ? 0.85 : 1.1),
      limits.min,
      direction === 'in' ? Math.min(limits.max, Math.max(zoom, limits.min * 3)) : limits.max,
    );
    if (Math.abs(next - zoom) < 0.01) return null;
    this.lastChange = now;
    return next;
  }
}
