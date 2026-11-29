import { lumaToModelInput } from '../cpuResize';
import { posePointToFrame } from '../pose';

// 8 x 4 luma plane with a distinct value per pixel and 2 bytes of row padding.
const WIDTH = 8,
  HEIGHT = 4,
  STRIDE = 10;
const luma = new Uint8Array(STRIDE * HEIGHT);
for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) luma[y * STRIDE + x] = y * 16 + x;
const plane = { width: WIDTH, height: HEIGHT, bytesPerRow: STRIDE };

describe('CPU model input fallback', () => {
  it.each([
    ['up', false],
    ['right', false],
    ['down', true],
    ['left', true],
  ] as const)('matches the GPU contract mapping for %s, mirrored %s', (orientation, mirrored) => {
    const size = 6;
    const out = lumaToModelInput(
      luma,
      plane,
      { width: WIDTH, height: HEIGHT, orientation, mirrored },
      size,
      false,
    );
    expect(out).toHaveLength(size * size * 3);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const p = posePointToFrame(
          { x: (i + 0.5) / size, y: (j + 0.5) / size },
          WIDTH,
          HEIGHT,
          orientation,
          mirrored,
          size,
        );
        const inside = p.x >= 0 && p.y >= 0 && p.x < WIDTH && p.y < HEIGHT;
        const expected = inside ? luma[Math.floor(p.y) * STRIDE + Math.floor(p.x)] : 0;
        const k = (j * size + i) * 3;
        expect([out[k], out[k + 1], out[k + 2]]).toEqual([expected, expected, expected]);
      }
  });

  it('pads with black outside the contained frame', () => {
    const out = lumaToModelInput(
      luma,
      plane,
      { width: WIDTH, height: HEIGHT, orientation: 'up', mirrored: false },
      4,
      false,
    );
    // A 2:1 frame in a square leaves the top and bottom rows empty.
    expect(Array.from(out.slice(0, 12))).toEqual(new Array(12).fill(0));
    expect(Array.from(out.slice(36))).toEqual(new Array(12).fill(0));
  });

  it('expands limited video range to full range', () => {
    const flat = new Uint8Array(STRIDE * HEIGHT).fill(235);
    const out = lumaToModelInput(
      flat,
      plane,
      { width: WIDTH, height: HEIGHT, orientation: 'up', mirrored: false },
      4,
      true,
    );
    expect(out[4 * 3]).toBe(255);
  });
});
