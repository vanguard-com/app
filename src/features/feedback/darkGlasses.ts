import type { Movements } from './faceLandmarker';

/** The value `share` of the way through a box of the 256-pixel face crop, from darkest to brightest. */
function level(crop: Float32Array, x: number, y: number, w: number, h: number, share: number) {
  'worklet';
  const values: number[] = [];
  for (let row = y - h; row < y + h; row++)
    for (let col = x - w; col < x + w; col++) values.push(crop[(row * 256 + col) * 3]);
  values.sort((a, b) => a - b);
  return values[Math.floor(share * (values.length - 1))];
}

/**
 * Dark lenses make even the bright parts of both eye areas darker than the skin, where a bare eye shows its
 * white and lid. The crop puts the eyes at (96, 100) and (160, 100). Skin is the middle of 2 cheeks and the
 * forehead, so it adjusts to any skin tone. Limits were set on the photos in docs/DECISIONS.md.
 */
export function darkLenses(crop: Float32Array): boolean {
  'worklet';
  const skins = [
    level(crop, 100, 148, 9, 7, 0.5),
    level(crop, 156, 148, 9, 7, 0.5),
    level(crop, 128, 60, 16, 6, 0.5),
  ].sort((a, b) => a - b);
  const skin = skins[1];
  // In a dark room everything is dark, so there is nothing to compare.
  if (skin < 0.08) return false;
  const bright = Math.max(level(crop, 96, 104, 14, 8, 0.8), level(crop, 160, 104, 14, 8, 0.8));
  if (bright < 0.5 * skin) return true;
  const under = Math.max(level(crop, 96, 118, 10, 4, 0.5), level(crop, 160, 118, 10, 4, 0.5));
  return bright < 0.7 * skin && under < 0.7 * skin;
}

const READINGS = 5,
  AGREE = 3;
/** 3 of the last 5 readings must agree, so 1 odd frame changes nothing. Turned faces give no reading. */
export class DarkGlasses {
  private recent: boolean[] = [];
  private id: number | undefined;
  private on = false;
  update(dark: boolean | undefined, id: number | undefined): boolean {
    if (id !== this.id) this.reset();
    this.id = id;
    if (dark === undefined) return this.on;
    this.recent.push(dark);
    if (this.recent.length > READINGS) this.recent.shift();
    if (this.recent.filter((r) => r !== this.on).length >= AGREE) this.on = !this.on;
    return this.on;
  }
  reset() {
    this.recent = [];
    this.id = undefined;
    this.on = false;
  }
}

/** Keeps smiles and mouth movements. Behind dark lenses, sad was found on 1 of 30 faces instead of 17. */
export function mouthOnly(values: Movements): Movements {
  return {
    ...values,
    wide: 0,
    squint: 0,
    browsDown: 0,
    browsUp: 0,
    angry: 0,
    disgusted: 0,
    scared: 0,
    sad: 0,
    surprised: 0,
  };
}
