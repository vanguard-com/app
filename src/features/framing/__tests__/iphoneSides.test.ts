import { analyseBox, previewBox, type Box } from '../model';

// A tester's 3 iPhone screenshots, as the visible part of the mirrored selfie preview from 0 to 1.
const photos: [string, Box, string, string][] = [
  ['off the left side', { x: -0.17, y: 0.18, width: 0.5, height: 0.42 }, 'up', 'left'],
  ['off the bottom', { x: 0.25, y: 0.72, width: 0.5, height: 0.42 }, 'left', 'down'],
  ['off the top', { x: 0.27, y: -0.12, width: 0.5, height: 0.42 }, 'right', 'up'],
];
const size = { width: 390, height: 844 };
// A portrait iPhone: the sensor lies on its side, so the preview's x is the sensor's y.
const toView = (p: { x: number; y: number }) => ({ x: p.y * size.width, y: p.x * size.height });
const onSensor = (b: Box) => ({ x: b.y, y: b.x, width: b.height, height: b.width });
/** What VisionCamera 5.2.3 did to a point of a frame marked 'right', before the postinstall patch. */
const turned = (b: Box) => ({ x: b.y, y: 1 - b.x - b.width, width: b.height, height: b.width });

it.each(photos)('guides a face %s', (_, face, heard, wanted) => {
  const say = (b: Box) => analyseBox(previewBox(b, size, toView), false).state;
  expect(say(turned(onSensor(face)))).toBe(heard);
  expect(say(onSensor(face))).toBe(wanted);
});
