import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import metadata from '../../../../assets/models/efficientdet-lite2.json';
import {
  ObjectTracker,
  backgroundWarnings,
  checkGap,
  containsFace,
  keepFor,
  parseDetections,
  parseDfineDetections,
  modelBoxToPreview,
  position,
  withFurniture,
  type Detection,
  type TrackedObject,
} from '../model';
const bottle: Detection = {
  label: 'bottle',
  box: { x: 0.1, y: 0.1, width: 0.15, height: 0.3 },
  score: 0.9,
};
function outputs(label = 43, confidence = 0.8) {
  const boxes = new Float32Array(100);
  boxes.set([0.1, 0.2, 0.5, 0.6]);
  const classes = new Float32Array(25);
  classes[0] = label;
  const scores = new Float32Array(25);
  scores[0] = confidence;
  return [boxes.buffer, classes.buffer, scores.buffer, new Float32Array([1]).buffer];
}
describe('bundled COCO output contract', () => {
  it('bundles the pinned object model', () => {
    const data = readFileSync('assets/models/efficientdet-lite2.tflite');
    expect(data.byteLength).toBe(metadata.bytes);
    expect(createHash('sha256').update(data).digest('hex')).toBe(metadata.sha256);
  });
  it('uses sparse zero-based COCO ids and ymin,xmin,ymax,xmax', () => {
    expect(parseDetections(outputs())).toEqual([
      {
        label: 'bottle',
        score: expect.closeTo(0.8),
        box: {
          x: expect.closeTo(0.2),
          y: expect.closeTo(0.1),
          width: expect.closeTo(0.4),
          height: expect.closeTo(0.4),
        },
      },
    ]);
    expect(parseDetections(outputs(0))[0].label).toBe('person');
  });
  it('rejects malformed tensors, unknown classes, low scores and NaN coordinates', () => {
    // A broken answer is an error, never an empty room.
    expect(() => parseDetections([])).toThrow();
    const broken = outputs();
    new Float32Array(broken[2]).fill(NaN);
    expect(() => parseDetections(broken)).toThrow();
    expect(parseDetections(outputs(11))).toEqual([]);
    expect(parseDetections(outputs(999))).toEqual([]);
    expect(parseDetections(outputs(43, 0.4))).toEqual([]);
    const bad = outputs();
    new Float32Array(bad[0])[0] = NaN;
    expect(parseDetections(bad)).toEqual([]);
  });
});
describe('D-FINE rows', () => {
  const rows = (...items: number[][]) => {
    const data = new Float32Array(1800);
    items.forEach((item, i) => data.set(item, i * 6));
    return [data.buffer];
  };
  it('reads dense classes, clamps edges and drops repeats of one object', () => {
    const found = parseDfineDetections(
      rows(
        [0.1, 0.2, 0.5, 0.6, 39, 0.8],
        [0.11, 0.21, 0.5, 0.6, 39, 0.9],
        [0.1, 0.7, 0.5, 0.9, 39, 0.7],
        [-0.1, 0, 1.2, 0.4, 0, 0.95],
        [0, 0, 1, 1, 79, 0.7],
      ),
    );
    expect(found.map((d) => d.label)).toEqual(['person', 'bottle', 'bottle', 'toothbrush']);
    expect(found[0].box).toMatchObject({ y: 0, height: 1 });
    expect(found[1].score).toBeCloseTo(0.9);
  });
  it('names furniture by its own types and limits, and drops repeats of the main list', () => {
    const furniture = parseDfineDetections(
      rows(
        [0.1, 0.1, 0.5, 0.3, 7, 0.7],
        [0.1, 0.6, 0.5, 0.9, 17, 0.6],
        [0.1, 0.1, 0.15, 0.15, 17, 0.9],
        [0.5, 0, 1, 1, 48, 0.8],
        [0, 0, 1, 1, 45, 0.95],
      ),
      true,
    );
    expect(furniture.map((d) => [d.label, d.room])).toEqual([
      ['stool', true],
      ['lamp', true],
    ]);
    const chair = { label: 'chair', score: 0.9, box: { x: 0, y: 0.5, width: 1, height: 0.5 } };
    expect(withFurniture([chair], furniture).map((d) => d.label)).toEqual(['chair', 'lamp']);
    expect(withFurniture([{ ...chair, label: 'person' }], furniture)).toHaveLength(3);
  });
  it('rejects malformed tensors, unknown classes, low scores and NaN', () => {
    expect(() => parseDfineDetections([])).toThrow();
    expect(() => parseDfineDetections([new Float32Array(6).buffer])).toThrow();
    expect(() => parseDfineDetections([new Float32Array(1800).fill(NaN).buffer])).toThrow();
    expect(
      parseDfineDetections(
        rows(
          [0, 0, 1, 1, 80, 0.9],
          [0, 0, 1, 1, 39, 0.6],
          [NaN, 0, 1, 1, 39, 0.9],
          [0, 0, 1, 1, 39, NaN],
        ),
      ),
    ).toEqual([]);
  });
});
describe('stable background list', () => {
  it('requires two observations and expires missing objects', () => {
    const tracker = new ObjectTracker();
    const unsure = { ...bottle, score: 0.7 };
    expect(tracker.update([unsure], 0)).toEqual([]);
    const confirmed = tracker.update([unsure], 1000);
    expect(confirmed).toHaveLength(1);
    expect(tracker.current(3501)).toEqual([]);
    expect(tracker.update([unsure], 4000)).toEqual([]);
    expect(tracker.update([bottle], 8000)).toHaveLength(1);
  });
  it.each([600, 1300, 2000, 3000])(
    'confirms objects on a phone that needs %i ms per check',
    (took) => {
      const tracker = new ObjectTracker(),
        unsure = { ...bottle, score: 0.7 },
        gap = checkGap(took);
      tracker.update([unsure], 0, keepFor(took));
      expect(tracker.update([unsure], gap, keepFor(took))).toHaveLength(1);
      // One missed check does not empty the list.
      expect(tracker.update([], gap * 2, keepFor(took))).toHaveLength(1);
      expect(tracker.update([], gap * 4, keepFor(took))).toEqual([]);
    },
  );
  it('matches each same-class object once and keeps positions separate', () => {
    const tracker = new ObjectTracker(),
      right = { ...bottle, box: { ...bottle.box, x: 0.8 } };
    tracker.update([bottle, right], 0);
    const next = tracker.update([right, bottle], 1000);
    expect(new Set(next.map((t) => t.id)).size).toBe(2);
    expect(next.map((t) => position(t.box))).toEqual(['right', 'left']);
  });
  it('excludes the person containing the selected face', () => {
    expect(
      containsFace(
        { x: 0, y: 0, width: 1, height: 1 },
        { x: 0.4, y: 0.2, width: 0.2, height: 0.2 },
      ),
    ).toBe(true);
    expect(containsFace(bottle.box, { x: 0.7, y: 0.7, width: 0.1, height: 0.1 })).toBe(false);
  });
});
describe('priority 3 warning evidence', () => {
  const face = { x: 0.4, y: 0.3, width: 0.2, height: 0.2 };
  const tracked = (patch: Partial<TrackedObject> = {}): TrackedObject => ({
    ...bottle,
    id: 1,
    seen: 2,
    first: 0,
    last: 1000,
    ...patch,
  });
  it('requires a selected face for backlight and does not identify windows', () => {
    expect(backgroundWarnings([], null, true, 1000)).toEqual([]);
    expect(backgroundWarnings([], face, true, 1000)).toEqual(['bright']);
  });
  it('includes stationary bystanders but excludes the presenter', () => {
    expect(
      backgroundWarnings(
        [tracked({ label: 'person', box: { x: 0, y: 0, width: 1, height: 1 } })],
        face,
        false,
        1000,
      ),
    ).toEqual([]);
    expect(backgroundWarnings([tracked({ label: 'person' })], face, false, 1000)).toEqual([
      'person',
    ]);
    expect(backgroundWarnings([tracked({ label: 'person' })], null, false, 1000)).toEqual([]);
  });
  it('expires old person detections', () => {
    expect(backgroundWarnings([tracked({ label: 'person' })], face, false, 1000)).toEqual([
      'person',
    ]);
    expect(backgroundWarnings([tracked({ label: 'person', last: 0 })], face, false, 3000)).toEqual(
      [],
    );
  });
  it('requires at least three objects close to the face', () => {
    const clutter = [1, 2, 3].map((id) =>
      tracked({ id, box: { x: 0.35 + id * 0.02, y: 0.3, width: 0.1, height: 0.15 } }),
    );
    expect(backgroundWarnings(clutter.slice(0, 2), face, false, 1000)).toEqual([]);
    expect(backgroundWarnings(clutter, face, false, 1000)).toEqual(['clutter']);
  });
});

describe('modelBoxToPreview', () => {
  // A portrait 480 x 640 picture on a tall phone screen, which cuts off its sides.
  const selfie = { width: 480, height: 640, flip: true },
    screen = { width: 390, height: 844 };
  const at = (x: number, y: number) => ({ x: x - 0.05, y: y - 0.05, width: 0.1, height: 0.1 });

  it('names sides as the mirrored selfie preview shows them', () => {
    // A tester's remote on the right and pillow on the left were both called "in the centre".
    expect(position(modelBoxToPreview(at(0.36, 0.48), selfie, screen)!)).toBe('right');
    expect(position(modelBoxToPreview(at(0.62, 0.55), selfie, screen)!)).toBe('left');
    expect(position(modelBoxToPreview(at(0.5, 0.2), selfie, screen)!)).toBe('centre');
  });
  it('does not mirror the back camera', () => {
    const back = { ...selfie, flip: false };
    expect(position(modelBoxToPreview(at(0.36, 0.5), back, screen)!)).toBe('left');
  });
  it('leaves out what the screen cuts off', () => {
    expect(modelBoxToPreview(at(0.17, 0.5), selfie, screen)).toBeNull();
  });
  it('covers the whole view when the shapes match', () => {
    const box = modelBoxToPreview({ x: 0.125, y: 0, width: 0.75, height: 1 }, selfie, {
      width: 300,
      height: 400,
    })!;
    expect([box.x, box.y, box.width, box.height].map((n) => Math.round(n * 1000) / 1000)).toEqual([
      0, 0, 1, 1,
    ]);
  });
});
