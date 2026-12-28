import type { Frame, Point } from 'react-native-vision-camera';
import type { ExpressionModels } from './expressionResources';
import { movementsFrom } from './teach';

// Adapted from face_blendshapes_graph.cc, Copyright 2023 The MediaPipe Authors.
// Licensed under Apache 2.0 (assets/models/LICENSE-MediaPipe.txt). The blendshape graph takes this exact subset
// of the 478 mesh points, in pixel XY order. See assets/models/mediapipe.json.
const SUBSET = [
  0, 1, 4, 5, 6, 7, 8, 10, 13, 14, 17, 21, 33, 37, 39, 40, 46, 52, 53, 54, 55, 58, 61, 63, 65, 66,
  67, 70, 78, 80, 81, 82, 84, 87, 88, 91, 93, 95, 103, 105, 107, 109, 127, 132, 133, 136, 144, 145,
  146, 148, 149, 150, 152, 153, 154, 155, 157, 158, 159, 160, 161, 162, 163, 168, 172, 173, 176,
  178, 181, 185, 191, 195, 197, 234, 246, 249, 251, 263, 267, 269, 270, 276, 282, 283, 284, 285,
  288, 291, 293, 295, 296, 297, 300, 308, 310, 311, 312, 314, 317, 318, 321, 323, 324, 332, 334,
  336, 338, 356, 361, 362, 365, 373, 374, 375, 377, 378, 379, 380, 381, 382, 384, 385, 386, 387,
  388, 389, 390, 397, 398, 400, 402, 405, 409, 415, 454, 466, 468, 469, 470, 471, 472, 473, 474,
  475, 476, 477,
];

export interface Movements {
  wide: number;
  squint: number;
  browsDown: number;
  browsUp: number;
  frown: number;
  jaw: number;
  smile: number;
  /** How far the 2 mouth corners differ in a smile. */
  half: number;
  // How closely the whole face matches each look, from 0 to 1. Sad and scared come from their own model,
  // both models vote on surprised, and the surer model decides disgusted, which can pass 1.
  angry: number;
  disgusted: number;
  scared: number;
  happy: number;
  sad: number;
  surprised: number;
}

// Bias, then a weight for the log of each looks score and each emotions score. Fitted on the labelled photos in
// docs/DECISIONS.md, "Both face models vote on surprised".
const VOTE = {
  rest: [
    1.443, 0.012, 0.111, -0.068, 0.003, -0.019, -0.083, 0.064, -0.016, 0.137, -0.055, -0.094, 0.091,
    0.091, -0.019, -0.042,
  ],
  happy: [
    -1.437, -0.027, -0.052, -0.094, 0.144, -0.083, -0.117, -0.111, -0.037, 0.008, 0.068, -0.072,
    0.209, -0.098, -0.058, -0.023,
  ],
  surprised: [
    -0.269, 0.012, 0.158, -0.063, -0.079, -0.071, 0.245, -0.043, -0.151, -0.025, -0.203, 0.051,
    -0.018, -0.059, -0.055, 0.146,
  ],
};
/** How much more both face models together favour surprised than a plain or happy face, from 0 to 1. */
export function surprisedVote(looks: ArrayLike<number>, emotions: ArrayLike<number>): number {
  'worklet';
  const total = (weights: number[]) => {
    let sum = weights[0];
    for (let i = 0; i < 7; i++) sum += weights[1 + i] * Math.log(Math.max(looks[i], 1e-3));
    for (let i = 0; i < 8; i++) sum += weights[8 + i] * Math.log(Math.max(emotions[i], 1e-3));
    return sum;
  };
  const other = Math.max(total(VOTE.rest), total(VOTE.happy));
  return 1 / (1 + Math.exp(other - total(VOTE.surprised)));
}

/** The face inside the aligned crop: 184 pixels square, averaged down to 64, from -1 to 1. */
export function looksInput(crop: Float32Array): Float32Array {
  'worklet';
  const input = new Float32Array(64 * 64);
  const at = new Int32Array(64 * 3);
  for (let i = 0; i < at.length; i++) at[i] = Math.floor(((i + 0.5) * 184) / 192);
  for (let row = 0; row < 64; row++)
    for (let col = 0; col < 64; col++) {
      let sum = 0;
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++)
          sum += crop[((40 + at[row * 3 + j]) * 256 + 36 + at[col * 3 + k]) * 3];
      input[row * 64 + col] = (sum / 9 - 0.5) * 2;
    }
  return input;
}

/** The same 184-pixel square, enlarged smoothly to 224 and normalised as the emotions model expects. */
export function emotionsInput(crop: Float32Array): Float32Array {
  'worklet';
  const size = 224;
  const input = new Float32Array(size * size * 3);
  const low = new Int32Array(size),
    high = new Int32Array(size),
    part = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const at = Math.max(0, Math.min(183, ((i + 0.5) * 184) / size - 0.5));
    low[i] = Math.floor(at);
    high[i] = Math.min(183, low[i] + 1);
    part[i] = at - low[i];
  }
  let out = 0;
  for (let row = 0; row < size; row++) {
    const top = (40 + low[row]) * 256 + 36,
      bottom = (40 + high[row]) * 256 + 36,
      down = part[row];
    for (let col = 0; col < size; col++) {
      const a = low[col],
        b = high[col],
        across = part[col];
      const above = crop[(top + a) * 3] * (1 - across) + crop[(top + b) * 3] * across;
      const below = crop[(bottom + a) * 3] * (1 - across) + crop[(bottom + b) * 3] * across;
      const value = above * (1 - down) + below * down;
      input[out++] = (value - 0.485) / 0.229;
      input[out++] = (value - 0.456) / 0.224;
      input[out++] = (value - 0.406) / 0.225;
    }
  }
  return input;
}

// ML Kit supplies camera coordinates. Map back to the sensor once, and use
// the nose to resolve which side of the eye line is down, including selfies.
export function faceCrop(frame: Frame, eyeA: Point, eyeB: Point, nose: Point): Float32Array | null {
  'worklet';
  if (
    !frame.isPlanar ||
    (frame.pixelFormat !== 'yuv-420-8-bit-video' && frame.pixelFormat !== 'yuv-420-8-bit-full')
  )
    return null;
  const a = frame.convertCameraPointToFramePoint(eyeA);
  const b = frame.convertCameraPointToFramePoint(eyeB);
  const n = frame.convertCameraPointToFramePoint(nose);
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2;
  let dx = b.x - a.x,
    dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const cross = dx * (n.y - y) - dy * (n.x - x);
  if (
    !Number.isFinite(distance) ||
    !Number.isFinite(cross) ||
    distance < 16 ||
    Math.abs(cross) < 0.15 * distance * distance
  )
    return null;
  if (cross < 0) {
    dx = -dx;
    dy = -dy;
  }
  const plane = frame.getPlanes()[0];
  if (!plane) return null;
  const width = plane.width,
    height = plane.height,
    stride = plane.bytesPerRow;
  if (width !== frame.width || height !== frame.height || stride < width) return null;
  const luma = new Uint8Array(plane.getPixelBuffer());
  if (luma.length < (height - 1) * stride + width) return null;
  const video = frame.pixelFormat === 'yuv-420-8-bit-video';
  const input = new Float32Array(256 * 256 * 3);
  // Align eyes to y=0.39 with a square spanning four eye separations.
  // Luminance replicated into RGB works on both planar and bi-planar YUV.
  const ux = dx / 64,
    uy = dy / 64;
  for (let row = 0; row < 256; row++) {
    const v = row + 0.5 - 256 * 0.39;
    let fx = x - 127.5 * ux - v * uy,
      fy = y - 127.5 * uy + v * ux;
    for (let col = 0; col < 256; col++, fx += ux, fy += uy) {
      const ix = Math.min(width - 1, Math.max(0, Math.floor(fx)));
      const iy = Math.min(height - 1, Math.max(0, Math.floor(fy)));
      const sample = luma[iy * stride + ix];
      const value = video ? Math.max(0, Math.min(1, (sample - 16) / 219)) : sample / 255;
      const base = (row * 256 + col) * 3;
      input[base] = value;
      input[base + 1] = value;
      input[base + 2] = value;
    }
  }
  return input;
}

export interface FaceReading {
  movements: Movements;
  /** Every score behind the movements, to compare with looks the user taught. */
  signature: number[];
}

export function measureMovements(
  input: Float32Array,
  models: ExpressionModels,
): FaceReading | null {
  'worklet';
  const outputs = models.mesh.runSync([input.buffer as ArrayBuffer]);
  // Output 1 is the face-presence logit. Output 2 is the tongue score.
  const presence = new Float32Array(outputs[1])[0];
  if (!Number.isFinite(presence) || presence < 1) return null;
  const mesh = new Float32Array(outputs[0]);
  if (mesh.length !== 478 * 3) return null;
  // A nearby face must not be attributed to the target. Iris centres should
  // lie near the two ML Kit eye anchors (96,100) and (160,100).
  for (const index of [468, 473]) {
    const x = mesh[3 * index],
      y = mesh[3 * index + 1];
    if (Math.hypot(x - (index === 468 ? 96 : 160), y - 100) > 23) return null;
  }
  const points = new Float32Array(146 * 2);
  for (let i = 0; i < SUBSET.length; i++) {
    const k = SUBSET[i] * 3;
    const x = mesh[k],
      y = mesh[k + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    points[2 * i] = x;
    points[2 * i + 1] = y;
  }
  const scores = new Float32Array(models.blends.runSync([points.buffer])[0]);
  if (scores.length !== 52) return null;
  for (let i = 0; i < 52; i++)
    if (!Number.isFinite(scores[i]) || scores[i] < 0 || scores[i] > 1) return null;
  const looks = new Float32Array(
    models.looks.runSync([looksInput(input).buffer as ArrayBuffer])[0],
  );
  if (looks.length !== 7) return null;
  for (let i = 0; i < 7; i++) if (!(looks[i] >= 0 && looks[i] <= 1.001)) return null;
  const raw = new Float32Array(
    models.emotions.runSync([emotionsInput(input).buffer as ArrayBuffer])[0],
  );
  if (raw.length !== 8) return null;
  let most = -Infinity,
    total = 0;
  for (let i = 0; i < 8; i++) {
    if (!Number.isFinite(raw[i])) return null;
    most = Math.max(most, raw[i]);
  }
  for (let i = 0; i < 8; i++) total += Math.exp(raw[i] - most);
  // Return scores only, never pixels or mesh.
  const signature: number[] = [];
  for (let i = 0; i < 52; i++) signature.push(scores[i]);
  for (let i = 0; i < 7; i++) signature.push(looks[i]);
  const emotions: number[] = [];
  for (let i = 0; i < 8; i++) emotions.push(Math.exp(raw[i] - most) / total);
  signature.push(emotions[3], emotions[6], emotions[2]);
  return {
    movements: { ...movementsFrom(signature), surprised: surprisedVote(looks, emotions) },
    signature,
  };
}
