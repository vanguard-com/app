import { DarkGlasses, darkLenses } from '../darkGlasses';

function face(skin: number, lens: number, white = lens, under = lens) {
  const crop = new Float32Array(256 * 256 * 3).fill(skin);
  const paint = (top: number, bottom: number, value: number) => {
    crop.fill(value, top * 256 * 3, bottom * 256 * 3);
  };
  paint(90, 114, lens);
  paint(108, 114, white);
  paint(114, 124, under);
  return crop;
}
it('sees dark lenses on light and dark skin, and not bare eyes or a dark room', () => {
  expect(darkLenses(face(0.7, 0.1))).toBe(true);
  expect(darkLenses(face(0.27, 0.08))).toBe(true);
  // Reflections make lenses brighter, but the area under the eyes stays dark.
  expect(darkLenses(face(0.5, 0.3))).toBe(true);
  expect(darkLenses(face(0.5, 0.3, 0.3, 0.48))).toBe(false);
  expect(darkLenses(face(0.27, 0.05, 0.3, 0.26))).toBe(false);
  expect(darkLenses(face(0.04, 0))).toBe(false);
});
it('needs 3 of 5 readings, keeps its answer on turned faces and starts again for someone else', () => {
  const glasses = new DarkGlasses();
  expect([true, false, true].map((d) => glasses.update(d, 1))).toEqual([false, false, false]);
  expect(glasses.update(true, 1)).toBe(true);
  expect(glasses.update(undefined, 1)).toBe(true);
  expect(glasses.update(false, 1)).toBe(true);
  expect(glasses.update(true, 2)).toBe(false);
});
