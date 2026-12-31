import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import type { Frame } from 'react-native-vision-camera';
import { strings } from '@/i18n';
import metadata from '../../../../assets/models/mediapipe.json';
import { loadExpressionModels, type ExpressionModels } from '../expressionResources';
import emotionsMetadata from '../../../../assets/models/face-emotions.json';
import looksMetadata from '../../../../assets/models/face-looks.json';
import {
  emotionsInput,
  faceCrop,
  looksInput,
  measureMovements,
  surprisedVote,
  type Movements,
} from '../faceLandmarker';
import { MovementTracker, Settler, strongestMovement } from '../movements';
import { movementsFrom, SIGNATURE_LENGTH } from '../teach';

const neutral: Movements = {
  wide: 0,
  squint: 0,
  browsDown: 0,
  browsUp: 0,
  frown: 0,
  jaw: 0,
  smile: 0,
  half: 0,
  angry: 0,
  disgusted: 0,
  scared: 0,
  happy: 0,
  sad: 0,
  surprised: 0,
};
const tensor = (...shape: number[]) => ({ shape, dataType: 'float32' });
const model = (inputs: number[][], outputs: number[][]) =>
  ({
    inputs: inputs.map((s) => tensor(...s)),
    outputs: outputs.map((s) => tensor(...s)),
    dispose: jest.fn(),
  }) as unknown as TfliteModel;

it.each([
  ...metadata.files,
  { name: 'face-looks.tflite', ...looksMetadata },
  { name: 'face-emotions.tflite', ...emotionsMetadata },
])('bundles the pinned $name model', ({ name, sha256, bytes }) => {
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
  const looks = model([[1, 64, 64, 1]], [[1, 7]]);
  const emotions = model([[1, 224, 224, 3]], [[1, 8]]);
  const invalid = model([[1, 146, 2]], [[51]]);
  jest
    .mocked(loadTensorflowModel)
    .mockResolvedValueOnce(mesh)
    .mockResolvedValueOnce(blends)
    .mockResolvedValueOnce(looks)
    .mockResolvedValueOnce(emotions)
    .mockResolvedValueOnce(mesh)
    .mockResolvedValueOnce(invalid);
  await expect(loadExpressionModels()).resolves.toEqual({ mesh, blends, looks, emotions });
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
  for (const i of [1, 2, 3, 19, 20, 21, 22, 25, 30, 31, 44, 45]) scores[i] = 0.75;
  scores[22] = 0.5;
  scores[45] = 0.5;
  const looks = new Float32Array([0.5, 0, 0.125, 0, 0.25, 0.125, 0]);
  // Scared is twice as likely as sad, and both far above the rest.
  const emotions = new Float32Array([-90, -90, -90, Math.log(2), -90, -90, 0, -90]);
  const blends = jest.fn((_inputs: ArrayBuffer[]) => [scores.buffer]);
  const pair = {
    mesh: { runSync: () => [xyz.buffer, presence.buffer] },
    blends: { runSync: blends },
    looks: { runSync: () => [looks.buffer] },
    emotions: { runSync: () => [emotions.buffer] },
  } as unknown as ExpressionModels;
  const run = () => measureMovements(new Float32Array(256 * 256 * 3), pair);
  const reading = run();
  expect(reading?.signature).toEqual([
    ...scores,
    ...looks,
    expect.closeTo(2 / 3),
    expect.closeTo(1 / 3),
    expect.closeTo(0),
  ]);
  expect(reading?.movements).toEqual({
    wide: 0.5,
    squint: 0.75,
    browsDown: 0.75,
    browsUp: 0.75,
    frown: 0.75,
    jaw: 0.75,
    smile: 0.5,
    half: 0.25,
    angry: 0.5,
    disgusted: expect.closeTo(0),
    scared: expect.closeTo(2 / 3),
    happy: 0,
    sad: expect.closeTo(1 / 3),
    surprised: expect.closeTo(surprisedVote(looks, [0, 0, 0, 2 / 3, 0, 0, 1 / 3, 0])),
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
it('enlarges the same face area for the emotions model and normalises it', () => {
  // Brightness rises evenly from left to right, so enlarging must keep a straight line.
  const crop = new Float32Array(256 * 256 * 3);
  for (let i = 0; i < 256 * 256; i++) crop.fill((i % 256) / 256, i * 3, i * 3 + 3);
  const input = emotionsInput(crop);
  expect(input).toHaveLength(224 * 224 * 3);
  const at = (row: number, col: number, channel: number) => input[(row * 224 + col) * 3 + channel];
  for (const col of [1, 100, 222])
    expect(at(50, col, 0) * 0.229 + 0.485).toBeCloseTo(
      (36 + ((col + 0.5) * 184) / 224 - 0.5) / 256,
      4,
    );
  expect(at(0, 0, 1) * 0.224 + 0.456).toBeCloseTo(36 / 256, 4);
  expect(at(223, 223, 2) * 0.225 + 0.406).toBeCloseTo(219 / 256, 4);
});
it.each([
  ['wide', 'Eyes wide open. You may look surprised.'],
  ['squint', 'Eyes narrowed.'],
  ['browsDown', 'Brows drawn down. You may look angry or serious.'],
  ['browsUp', 'Eyebrows raised.'],
  ['frown', 'Mouth corners turned down. You may look sad.'],
  ['jaw', 'Mouth open.'],
  ['smile', 'Smiling. You look happy.'],
  ['half', 'Half smile.'],
])('describes %s without inferring emotion', (key, label) => {
  const movement = strongestMovement({ ...neutral, [key]: 0.9 }, null, false);
  expect(movement).toBe(key);
  const observed = { movement, eyeContact: true, posture: 'good' as const, smiling: false };
  expect(strings.feedback.expression(observed)).toBe(label);
  expect(strings.feedback.status(observed)).toContain(label);
  expect(strings.feedback.expression({ ...observed, eyesClosed: true })).toBeNull();
});
it.each([
  [{ angry: 0.55 }, 'angry', 'You may look angry.'],
  [{ sad: 0.7 }, 'sad', 'You may look sad.'],
  [{ surprised: 0.8 }, 'surprised', 'You may look surprised.'],
  [{ surprised: 0.8, scared: 0.5 }, 'surprised|scared', 'You may look surprised or scared.'],
  [{ browsUp: 0.6, jaw: 0.3 }, 'surprised', 'You may look surprised.'],
  [{ scared: 0.5, surprised: 0.1 }, 'scared', 'You may look scared.'],
  [{ disgusted: 1.1, angry: 0.2 }, 'disgusted', 'You may look disgusted.'],
])('turns %j into a hedged look', (scores, look, label) => {
  const movement = strongestMovement({ ...neutral, ...scores }, null, false);
  expect(movement).toBe(look);
  const seen = { movement, eyeContact: true, posture: 'good' as const, smiling: false };
  expect(strings.feedback.expression(seen)).toBe(label);
  expect(strings.feedback.expression(seen, 'back')).toBe(label.replace('You', 'This face'));
  // A calibrated face that always looks this way is not described, and a smile always wins.
  expect(
    strongestMovement({ ...neutral, ...scores }, { ...neutral, ...scores }, false),
  ).toBeUndefined();
  expect(
    strongestMovement({ ...neutral, ...scores, jaw: 0, smile: 0.8, happy: 0.9 }, null, false),
  ).toBe('smile');
});
it('does not call a crying face a smile', () => {
  const crying = { ...neutral, smile: 0.73, jaw: 0.3, sad: 0.67, happy: 0.04 };
  expect(strongestMovement(crying, null, false)).toBe('sad');
  expect(strongestMovement({ ...crying, happy: 0.3 }, null, false)).toBe('laugh');
  expect(strongestMovement({ ...crying, sad: 0.5 }, null, false)).toBe('laugh');
});
it('names disgusted when either face model is sure, and reads faces taught before that score', () => {
  const look = (own: number, second?: number) => {
    const scores = new Array<number>(SIGNATURE_LENGTH).fill(0);
    scores[53] = own;
    if (second !== undefined) scores.push(second);
    return strongestMovement(movementsFrom(scores), null, false);
  };
  expect(look(0.09, 0)).toBe('disgusted');
  expect(look(0, 0.7)).toBe('disgusted');
  expect(look(0.05, 0.5)).toBeUndefined();
  expect(look(0.09)).toBe('disgusted');
  expect(look(0)).toBeUndefined();
});
it('reads broad smiles as smiles, open ones as big smiles', () => {
  expect(
    strongestMovement({ ...neutral, smile: 0.94, browsDown: 0.79, squint: 0.65 }, null, false),
  ).toBe('smile');
  expect(strongestMovement({ ...neutral, smile: 0.9, jaw: 0.5, wide: 0.5 }, null, true)).toBe(
    'laugh',
  );
  expect(strongestMovement({ ...neutral, happy: 0.9, angry: 0.6 }, null, false)).toBeUndefined();
  expect(strongestMovement(neutral, null, false)).toBeUndefined();
});
it('needs less proof for a look that rises above how the same face usually looks', () => {
  const tracker = new MovementTracker();
  const say = (sad: number, at: number, id = 1) =>
    tracker.update({ ...neutral, sad }, id, at, false);
  let at = 0;
  // A face that always scores 0.4 for sad stays undescribed.
  for (let i = 0; i < 20; i++) expect(say(0.4, (at += 200))).toBeUndefined();
  expect(say(0.4, (at += 200), 2)).toBeUndefined();
  for (let i = 0; i < 15; i++) say(0.1, (at += 200), 2);
  for (let i = 0; i < 4; i++) say(0.4, (at += 200), 2);
  expect(say(0.4, (at += 200), 2)).toBe('sad');
});
it('needs 3 of the last 5 readings to agree, and names both looks when it keeps switching', () => {
  const run = (...readings: Parameters<Settler['update']>[0][]) => {
    const settler = new Settler();
    return readings.map((reading) => settler.update(reading));
  };
  const none = undefined;
  expect(run('sad', 'sad', 'sad')).toEqual([none, none, 'sad']);
  // One odd reading neither shows nor hides a look. Three plain ones clear it.
  expect(run('sad', 'sad', 'sad', 'angry', none, 'sad').at(-1)).toBe('sad');
  expect(run(none, none, none, 'sad', none).at(-1)).toBeUndefined();
  expect(run('sad', 'sad', 'sad', none, none, none).at(-1)).toBeUndefined();
  expect(run('angry', 'scared', 'angry', 'scared').at(-1)).toBe('angry|scared');
  expect(run('angry', 'scared', 'angry', 'scared', 'scared').at(-1)).toBe('scared');
  // An old answer goes once the face has moved on, even when no new look wins.
  expect(run('sad', 'sad', 'sad', 'angry', 'jaw', 'wide', 'squint').at(-1)).toBeUndefined();
  const seen = {
    movement: 'angry|scared',
    eyeContact: true,
    posture: 'good',
    smiling: false,
  } as const;
  expect(strings.feedback.expression(seen)).toBe('You may look angry or scared.');
  expect(strings.feedback.expression(seen, 'back')).toBe('This face may look angry or scared.');
});
it('calls a plain face neutral only once the whole face was read', () => {
  const plain = { eyeContact: true, posture: 'good' as const, smiling: false };
  expect(strings.feedback.expression(plain)).toBe('No smile detected.');
  const read = { ...plain, faceRead: true };
  expect(strings.feedback.expression(read)).toBe('Neutral expression.');
  expect(strings.feedback.status(read, 'back')).toContain('Neutral expression.');
  expect(strings.feedback.expression({ ...read, movement: 'sad' })).toBe('You may look sad.');
});
it('lets both face models vote on surprised', () => {
  const plain = [0, 0, 0, 0, 0, 0, 1],
    surprised = [0, 0, 0, 0, 0, 1, 0];
  const plain8 = [0, 0, 0, 0, 0, 1, 0, 0],
    surprised8 = [0, 0, 0, 0, 0, 0, 0, 1];
  const both = surprisedVote(surprised, surprised8),
    one = surprisedVote(surprised, plain8),
    neither = surprisedVote(plain, plain8);
  expect(both).toBeGreaterThan(0.69);
  expect(both).toBeGreaterThan(one);
  expect(one).toBeGreaterThan(neither);
  expect(neither).toBeLessThan(0.3);
});
it('averages the face down to a 64 pixel square', () => {
  const crop = new Float32Array(256 * 256 * 3);
  for (let row = 0; row < 256; row++)
    for (let col = 0; col < 256; col++) crop[(row * 256 + col) * 3] = col < 128 ? 0 : 1;
  const input = looksInput(crop);
  expect(input).toHaveLength(4096);
  expect([input[0], input[31], input[32], input[63]]).toEqual([-1, -1, 1, 1]);
});
it('uses the relaxed face the user taught, resets across subjects and discards isolated readings', () => {
  const tracker = new MovementTracker();
  const signature = (brows: number) => {
    const scores = new Array<number>(SIGNATURE_LENGTH).fill(0);
    scores[1] = scores[2] = brows;
    return scores;
  };
  const taught = { rest: signature(0.65), looks: {} };
  const say = (brows: number, at: number, id = 1, face: typeof taught | null = taught) =>
    tracker.update({ ...neutral, browsDown: brows }, id, at, false, signature(brows), face);
  say(0.65, 200);
  expect(say(0.65, 400)).toBeUndefined();
  for (const t of [600, 800, 1000, 1200]) say(0.95, t);
  expect(say(0.95, 1400)).toBe('browsDown');
  expect(say(0.65, 1600, 2, null)).toBeUndefined();
  for (const t of [1800, 2000]) expect(say(0.65, t, 2, null)).toBeUndefined();
  expect(say(0.65, 2200, 2, null)).toBe('browsDown');
  expect(say(0.65, 4000, 2, null)).toBeUndefined();
  tracker.update(undefined, 2, 4200, false);
  expect(say(0.65, 4400, 2, null)).toBeUndefined();
});
it('names a subtle look once the user has taught it, but a smile still comes first', () => {
  const signature = (sad: number) => {
    const scores = new Array<number>(SIGNATURE_LENGTH).fill(0);
    scores[3] = scores[30] = scores[31] = sad;
    return scores;
  };
  const taught = { rest: signature(0), looks: { sad: signature(0.3) } };
  const run = (face: typeof taught | null, extra: Partial<Movements> = {}) => {
    const tracker = new MovementTracker();
    const say = (at: number) =>
      tracker.update({ ...neutral, ...extra }, 1, at, false, signature(0.28), face);
    for (const t of [200, 400, 600]) say(t);
    return say(800);
  };
  expect(run(null)).toBeUndefined();
  expect(run(taught)).toBe('sad');
  expect(run(taught, { smile: 0.9 })).toBe('smile');
});

it('tells the person filming about someone else on the back camera, without instructions', () => {
  const seen = {
    movement: 'sad' as const,
    eyeContact: false,
    posture: 'slouching' as const,
    smiling: false,
  };
  expect(strings.feedback.status(seen, 'back')).toBe(
    'Looking away from camera. This face may look sad. Slouching.',
  );
  expect(strings.feedback.status(seen, 'front')).toBe(
    'Look at camera. You may look sad. Sit up straight.',
  );
  expect(Object.values(strings.feedback.backCues).join(' ')).not.toMatch(/\byour?\b/i);
});
