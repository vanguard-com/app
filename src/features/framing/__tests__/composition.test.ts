import { defaultShot, suggestShot, type Composition } from '../composition';
import { analyseBox, FramingTracker } from '../model';

it.each([
  ['a close-up in the centre', 'centre', 'close'],
  ['Show more background with me on the RIGHT', 'right', 'wide'],
  ['A wide shot with room on the right for my slides', 'left', 'wide'],
  ['Leave space to my left for captions', 'right', 'flexible'],
  ['I want a centered headshot', 'centre', 'close'],
  ['Reset', 'free', 'flexible'],
])('interprets %s', (text, position, size) =>
  expect(suggestShot(text)).toEqual({ position, size }),
);
it.each(['', 'the mountains at dusk', 'left and right', 'not centred', 'a close-up but wide'])(
  'leaves ambiguous or unknown speech unapplied: %s',
  (text) => expect(suggestShot(text)).toBeNull(),
);

const shot: Composition = { position: 'left', size: 'wide' };
const centre = { x: 0.4, y: 0.4, width: 0.2, height: 0.2 };
it('guides towards the selected third in preview coordinates', () => {
  expect(analyseBox(centre, false, 0.8, false, shot).state).toBe('right');
  expect(analyseBox(centre, true, 0.8, false, shot).state).toBe('left');
  expect(analyseBox({ ...centre, x: 1 / 3 - 0.1 }, false, 0.8, false, shot).state).toBe('good');
  expect(analyseBox(centre, false, 0.8, false, { ...shot, position: 'right' }).state).toBe('left');
  expect(
    analyseBox(centre, false, 0.8, false, { ...shot, size: 'close', position: 'centre' }).state,
  ).toBe('closer');
  expect(analyseBox({ ...centre, height: 0.38 }, false, 0.8, false, shot).state).toBe('back');
});
it('preserves the margin for large faces and does not chase impossible placements', () => {
  const left = { ...shot, size: 'close' } as const;
  expect(analyseBox({ ...centre, x: 0.15, width: 0.4 }, false, 0.6, false, left).state).toBe(
    'left',
  );
  expect(analyseBox({ ...centre, x: 0.2, width: 0.4 }, false, 0.6, false, left).state).toBe('good');
  expect(analyseBox({ ...centre, x: 0.2, width: 0.5 }, false, 0.6, false, left).state).toBe('back');
});
it('uses actual observations during settling, never a stale box when a bystander replaces the target', () => {
  const tracker = new FramingTracker(0);
  const face = { box: centre, id: 1 };
  expect(tracker.update([face], 0, false, 0.8, defaultShot).state).toBe('searching');
  expect(tracker.observation).toEqual(centre);
  tracker.update([face], 300, false, 0.8);
  tracker.update([{ id: 2, box: { ...face.box, x: 0.7 } }], 350, false, 0.8);
  expect(tracker.observation).toBeNull();
});
