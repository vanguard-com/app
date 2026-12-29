import type { Box } from '@/features/framing/model';
import { COCO_LABELS, DENSE_LABELS, ROOM_LABELS } from './labels';

export interface Detection {
  label: string;
  box: Box;
  score: number;
  /** From the furniture model: part of the room, so never counted as clutter. */
  room?: boolean;
}
export interface TrackedObject extends Detection {
  id: number;
  seen: number;
  first: number;
  last: number;
}
export type BackgroundWarning = 'bright' | 'person' | 'clutter';
export const STALE_MS = 2500;
/** D-FINE large, D-FINE small, then EfficientDet-Lite2 for the slowest phones. */
export type ObjectModelKind = 'large' | 'small' | 'fast';
export const LIGHTER_MODEL = { large: 'small', small: 'fast', fast: null } as const;
export const OBJECT_INPUT_SIZE = { large: 640, small: 640, fast: 448 } as const;
export const DFINE_ROWS = 300;
export const MIN_DFINE_SCORE = 0.65;
/** A phone that needs longer than this for one check moves to the next lighter model, which names fewer objects. */
export const SLOW_CHECK_MS = 1500;
/** With the furniture model, a check with large takes about 1.7 times as long as with small. This leaves it under a second. */
export const QUICK_CHECK_MS = 580;
/** Furniture smaller than this part of the picture was named wrongly more often. */
const MIN_ROOM_AREA = 0.01;
/** Sure enough to list after 1 check. Only 2% of these were wrong on 160 test photos. */
export const SURE_SCORE = 0.75;
/** Rest at least as long as a check takes, so a slower phone stays cool. */
export function checkGap(took: number): number {
  'worklet';
  return Math.max(1000, took * 2);
}
/** Long enough for an object to survive 1 missed check, however slow this phone is. */
export const keepFor = (took: number) => Math.max(STALE_MS, checkGap(took) * 2 + 500);
export const MAX_DETECTIONS = 25;
export const MIN_OBJECT_SCORE = 0.5;

// Worklets capture each other when this file loads, so `overlap` must stay above its callers.
export function overlap(a: Box, b: Box): number {
  'worklet';
  const area =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return area / (a.width * a.height + b.width * b.height - area || 1);
}

export function parseDetections(outputs: readonly ArrayBuffer[]): Detection[] {
  'worklet';
  // A broken answer must never look like an empty room.
  if (outputs.length !== 4) throw new Error('Unexpected object output');
  const boxes = new Float32Array(outputs[0]),
    classes = new Float32Array(outputs[1]),
    scores = new Float32Array(outputs[2]),
    count = new Float32Array(outputs[3])[0];
  if (
    boxes.length !== MAX_DETECTIONS * 4 ||
    classes.length !== MAX_DETECTIONS ||
    scores.length !== MAX_DETECTIONS ||
    !Number.isFinite(count) ||
    !scores.some((v) => Number.isFinite(v))
  )
    throw new Error('Unexpected object output');
  const result: Detection[] = [];
  for (let i = 0; i < Math.min(MAX_DETECTIONS, count); i++) {
    const label = COCO_LABELS[Math.round(classes[i])];
    const y = boxes[i * 4],
      x = boxes[i * 4 + 1],
      height = boxes[i * 4 + 2] - y,
      width = boxes[i * 4 + 3] - x;
    if (
      scores[i] >= MIN_OBJECT_SCORE &&
      label &&
      label !== '???' &&
      [x, y, width, height, scores[i]].every(Number.isFinite) &&
      width > 0 &&
      height > 0
    )
      result.push({ label, score: scores[i], box: { x, y, width, height } });
  }
  return result;
}
/**
 * D-FINE rows are ymin, xmin, ymax, xmax, class, score. Repeats of one object are dropped.
 * `room` reads the furniture model, which has its own types and limits.
 */
export function parseDfineDetections(outputs: readonly ArrayBuffer[], room = false): Detection[] {
  'worklet';
  if (outputs.length !== 1) throw new Error('Unexpected object output');
  const rows = new Float32Array(outputs[0]);
  if (rows.length !== DFINE_ROWS * 6 || !rows.some((v) => Number.isFinite(v)))
    throw new Error('Unexpected object output');
  const found: Detection[] = [];
  for (let i = 0; i < rows.length; i += 6) {
    const score = rows[i + 5];
    const type = Math.round(rows[i + 4]);
    const known = room ? ROOM_LABELS[type] : { label: DENSE_LABELS[type], min: MIN_DFINE_SCORE };
    if (!known || !(score >= known.min && score <= 1)) continue;
    const label = known.label;
    const y = Math.max(0, rows[i]),
      x = Math.max(0, rows[i + 1]),
      height = Math.min(1, rows[i + 2]) - y,
      width = Math.min(1, rows[i + 3]) - x;
    if (label && width > 0 && height > 0 && (!room || width * height >= MIN_ROOM_AREA))
      found.push({ label, score, box: { x, y, width, height }, ...(room ? { room } : null) });
  }
  found.sort((a, b) => b.score - a.score);
  const result: Detection[] = [];
  for (const d of found)
    if (!result.some((kept) => kept.label === d.label && overlap(kept.box, d.box) > 0.5))
      result.push(d);
  return result;
}
/** Adds furniture, except where the main model already named the same thing. */
export function withFurniture(objects: Detection[], furniture: Detection[]): Detection[] {
  'worklet';
  return objects.concat(
    furniture.filter(
      (f) => !objects.some((o) => o.label !== 'person' && overlap(o.box, f.box) > 0.6),
    ),
  );
}
/**
 * Places an object straight from the upright picture the model saw onto the preview, which fills its view.
 * The model input is square with the picture centred in it.
 */
export function modelBoxToPreview(
  box: Box,
  picture: { width: number; height: number; flip: boolean },
  view: { width: number; height: number },
): Box | null {
  if (!(picture.width > 0 && picture.height > 0 && view.width > 0 && view.height > 0)) return null;
  const longest = Math.max(picture.width, picture.height),
    fill = Math.max(view.width / picture.width, view.height / picture.height),
    // Preview sizes per model unit.
    sx = (longest * fill) / view.width,
    sy = (longest * fill) / view.height;
  const x = (box.x - 0.5) * sx + 0.5,
    width = box.width * sx,
    y = (box.y - 0.5) * sy + 0.5,
    height = box.height * sy;
  // The camera sees a little more than the screen shows.
  if (x >= 1 || y >= 1 || x + width <= 0 || y + height <= 0) return null;
  return {
    x: picture.flip ? 1 - x - width : x,
    y,
    width,
    height,
  };
}
export function position(box: Box): 'left' | 'centre' | 'right' {
  const x = box.x + box.width / 2;
  return x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'centre';
}
export function containsFace(box: Box, face: Box | null): boolean {
  if (!face) return false;
  const x = face.x + face.width / 2,
    y = face.y + face.height / 2;
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}
export class ObjectTracker {
  private tracks: TrackedObject[] = [];
  private nextId = 1;
  private keep = STALE_MS;
  update(detections: Detection[], at: number, keep = STALE_MS): TrackedObject[] {
    this.keep = keep;
    const remaining = this.tracks.filter((t) => at - t.last <= keep);
    const updated: TrackedObject[] = [];
    for (const d of detections) {
      let best = -1,
        score = 0.25;
      remaining.forEach((t, i) => {
        const s = t.label === d.label ? overlap(t.box, d.box) : 0;
        if (s > score) {
          score = s;
          best = i;
        }
      });
      const old = best >= 0 ? remaining.splice(best, 1)[0] : null;
      updated.push(
        old
          ? {
              ...d,
              id: old.id,
              seen: old.seen + 1,
              first: old.first,
              last: at,
              box: {
                x: old.box.x * 0.3 + d.box.x * 0.7,
                y: old.box.y * 0.3 + d.box.y * 0.7,
                width: d.box.width,
                height: d.box.height,
              },
            }
          : {
              ...d,
              id: this.nextId++,
              seen: 1,
              first: at,
              last: at,
            },
      );
    }
    this.tracks = [...updated, ...remaining];
    return this.current(at);
  }
  current(at: number): TrackedObject[] {
    return this.tracks.filter(
      (t) => (t.seen >= 2 || t.score >= SURE_SCORE) && at - t.last <= this.keep,
    );
  }
}
/** Heuristics describe observable distractions; neither COCO nor luminance identifies a window. */
export function backgroundWarnings(
  objects: TrackedObject[],
  face: Box | null,
  bright: boolean,
  now: number,
  recent = 1200,
): BackgroundWarning[] {
  const fresh = objects.filter((o) => now - o.last <= recent);
  const warnings: BackgroundWarning[] = [];
  if (bright && face) warnings.push('bright');
  const people = fresh.filter((item) => item.label === 'person');
  if (
    (face || people.length > 1) &&
    people.some((o) => !containsFace(o.box, face) && now - o.first < 6000)
  )
    warnings.push('person');
  if (face) {
    const near = {
      x: face.x - 0.12,
      y: face.y - 0.12,
      width: face.width + 0.24,
      height: face.height + 0.24,
    };
    if (
      fresh.filter((o) => o.label !== 'person' && !o.room && overlap(o.box, near) > 0.015).length >=
      3
    )
      warnings.push('clutter');
  }
  return warnings;
}
