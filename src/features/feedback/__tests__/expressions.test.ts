import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import type { Frame } from 'react-native-vision-camera';
import { strings } from '@/i18n';
import metadata from '../../../../assets/models/mediapipe.json';
import { loadExpressionModels, type ExpressionModels } from '../expressionResources';
import { faceCrop, measureMovements, type Movements } from '../faceLandmarker';
import { MovementTracker, strongestMovement } from '../movements';

const neutral: Movements = {
  wide: 0,
  squint: 0,
  browsDown: 0,
  browsUp: 0,
  frown: 0,
  jaw: 0,
  smile: 0,
  innerUp: 0,
  stretch: 0,
};
const tensor = (...shape: number[]) => ({ shape, dataType: 'float32' });
const model = (inputs: number[][], outputs: number[][]) =>
  ({
    inputs: inputs.map((s) => tensor(...s)),
    outputs: outputs.map((s) => tensor(...s)),
    dispose: jest.fn(),
  }) as unknown as TfliteModel;

it.each(metadata.files)('bundles the pinned $name model', ({ name, sha256, bytes }) => {
  const data = readFileSync('assets/models/' + name);
  expect(data.byteLength).toBe(bytes);
  expect(createHash('sha256').update(data).digest('hex')).toEqual(sha256);
});
it('checks both model contracts and frees partially loaded resources on error', async () => {
  const mesh = model(
    [[1, 256, 256, 3]],
    [
      [1, 1, 1, 1434],
      [1, 1, 1, 1],
      [1, 1],
    ],
  );
  const blends = model([[1, 146, 2]], [[52]]);
  const invalid = model([[1, 146, 2]], [[51]]);
  jest
    .mocked(loadTensorflowModel)
    .mockResolvedValueOnce(mesh)
    .mockResolvedValueOnce(blends)
    .mockResolvedValueOnce(mesh)
    .mockResolvedValueOnce(invalid);
  await expect(loadExpressionModels()).resolves.toEqual({ mesh, blends });
  expect(mesh.dispose).not.toHaveBeenCalled();
  await expect(loadExpressionModels()).rejects.toThrow('blendshape');
  expect(invalid.dispose).toHaveBeenCalledTimes(1);
  expect(mesh.dispose).toHaveBeenCalledTimes(1);
});
it('aligns the eyes in a padded video plane even when the anchors are reversed', () => {
  const data = new Uint8Array(260 * 256).fill(16);
  data[260 * 100 + 96] = 235;
  const frame = {
    width: 256,
    height: 256,
    isPlanar: true,
    pixelFormat: 'yuv-420-8-bit-video',
    convertCameraPointToFramePoint: (p: unknown) => p,
    getPlanes: () => [
      { width: 256, height: 256, bytesPerRow: 260, getPixelBuffer: () => data.buffer },
    ],
  } as unknown as Frame;
  const a = { x: 160, y: 100 },
    b = { x: 96, y: 100 };
  expect(faceCrop(frame, a, a, b)).toBeNull();
  const crop = faceCrop(frame, a, b, { x: 128, y: 135 })!;
  const index = (100 * 256 + 96) * 3;
  expect(Array.from(crop.slice(index, index + 6))).toEqual([1, 1, 1, 0, 0, 0]);
});
it('passes the ordered XY subset, rejects low confidence and mismatched faces and validates scores', () => {
  const xyz = new Float32Array(1434);
  xyz.set([96, 100], 468 * 3);
  xyz.set([160, 100], 473 * 3);
  xyz.set([12, 34, 56], 477 * 3);
  const presence = new Float32Array([20]);
  const scores = new Float32Array(52);
  for (const i of [1, 2, 3, 19, 20, 21, 22, 25, 30, 31, 44, 45, 46, 47]) scores[i] = 0.75;
  scores[22] = 0.5;
  const blends = jest.fn((_inputs: ArrayBuffer[]) => [scores.buffer]);
  const pair = {
    mesh: { runSync: () => [xyz.buffer, presence.buffer] },
    blends: { runSync: blends },
  } as unknown as ExpressionModels;
  const run = () => measureMovements(new Float32Array(256 * 256 * 3), pair);
  expect(run()).toEqual({
    wide: 0.5,
    squint: 0.75,
    browsDown: 0.75,
    browsUp: 0.75,
    frown: 0.75,
    jaw: 0.75,
    smile: 0.75,
    innerUp: 0.75,
    stretch: 0.75,
  });
  const xy = new Float32Array(blends.mock.calls[0][0][0]);
  expect(xy.length).toEqual(292);
  expect(Array.from(xy.slice(-2))).toEqual([12, 34]);
  presence[0] = -10;
  expect(run()).toBeNull();
  presence[0] = 20;
  xyz[468 * 3] = 20;
  expect(run()).toBeNull();
  expect(blends).toHaveBeenCalledTimes(1);
  xyz[468 * 3] = 96;
  scores[0] = NaN;
  expect(run()).toBeNull();
});
it.each([
  ['wide', 'Eyes wide open.'],
  ['squint', 'Eyes narrowed.'],
  ['browsDown', 'Brows drawn down.'],
  ['browsUp', 'Eyebrows raised.'],
  ['frown', 'Mouth corners turned down.'],
  ['jaw', 'Mouth open.'],
  ['smile', 'Smiling.'],
])('describes %s without inferring emotion', (key, label) => {
  const movement = strongestMovement({ ...neutral, [key]: 0.9 }, null, false);
  expect(movement).toBe(key);
  const observed = { movement, eyeContact: true, posture: 'good' as const, smiling: false };
  expect(strings.feedback.expression(observed)).toBe(label);
  expect(strings.feedback.status(observed)).toContain(label);
  expect(strings.feedback.expression({ ...observed, eyesClosed: true })).toBeNull();
});
it.each([
  [{ browsDown: 0.8, frown: 0.7 }, 'angry', 'You may look angry.'],
  [{ browsDown: 0.8, wide: 0.6 }, 'angry', 'You may look angry.'],
  [{ browsUp: 0.8, wide: 0.6 }, 'surprised', 'You may look surprised.'],
  [{ browsUp: 0.8, jaw: 0.6 }, 'surprised', 'You may look surprised.'],
  [{ innerUp: 0.7, frown: 0.6 }, 'sad', 'You may look sad.'],
  [{ browsUp: 0.8, innerUp: 0.8, wide: 0.6, stretch: 0.6 }, 'scared', 'You may look scared.'],
])('combines %j into a hedged look', (scores, look, label) => {
  const movement = strongestMovement({ ...neutral, ...scores }, null, false);
  expect(movement).toBe(look);
  expect(
    strings.feedback.expression({ movement, eyeContact: true, posture: 'good', smiling: false }),
  ).toBe(label);
  // One movement alone stays a plain description, and a smile always wins.
  expect(
    strongestMovement({ ...neutral, browsDown: 0.8, smile: 0.9, frown: 0.7 }, null, false),
  ).toBe('smile');
  expect(
    strongestMovement({ ...neutral, ...scores }, { ...neutral, ...scores }, false),
  ).toBeUndefined();
});
it('never describes raised inner brows or stretched lips alone', () => {
  expect(strongestMovement({ ...neutral, innerUp: 0.9 }, null, false)).toBeUndefined();
  expect(strongestMovement({ ...neutral, stretch: 0.9 }, null, false)).toBeUndefined();
  expect(
    strongestMovement({ ...neutral, browsDown: 0.8, innerUp: 0.7, frown: 0.6 }, null, false),
  ).toBe('angry');
});
it('avoids misreading broad smiles as lowered brows or squints', () => {
  expect(
    strongestMovement({ ...neutral, smile: 0.94, browsDown: 0.79, squint: 0.65 }, null, false),
  ).toBe('smile');
  expect(strongestMovement({ ...neutral, wide: 0.8, smile: 0.94 }, null, true)).toBe('wide');
  expect(strongestMovement(neutral, null, false)).toBeUndefined();
});
it('measures a resting baseline, resets across subjects and discards isolated readings', () => {
  const tracker = new MovementTracker();
  const resting = { ...neutral, browsDown: 0.58 };
  tracker.begin(0);
  for (let i = 1; i <= 14; i++) tracker.update(resting, 1, i * 200, false);
  expect(tracker.calibrating).toBe(true);
  tracker.update(resting, 1, 3000, false);
  expect(tracker.calibrating).toBe(false);
  tracker.update(resting, 1, 3200, false);
  expect(tracker.update(resting, 1, 3400, false)).toBeUndefined();
  for (const t of [3600, 3800]) tracker.update({ ...neutral, browsDown: 0.95 }, 1, t, false);
  expect(tracker.update({ ...neutral, browsDown: 0.95 }, 1, 4000, false)).toBe('browsDown');
  expect(tracker.update(resting, 2, 4200, false)).toBeUndefined();
  expect(tracker.update(resting, 2, 4400, false)).toBe('browsDown');
  expect(tracker.update(resting, 2, 6000, false)).toBeUndefined();
  tracker.update(undefined, 2, 6200, false);
  expect(tracker.update(resting, 2, 6400, false)).toBeUndefined();
  tracker.begin(6600);
  tracker.reset();
  expect(tracker.calibrating).toBe(false);
});
