import type { CameraOrientation, Frame } from 'react-native-vision-camera';

import { posePointToFrame } from './pose';

/**
 * CPU fallback for phones whose GPU lacks the Vulkan extensions the camera resizer needs.
 * Builds a square uint8 RGB model input from the frame's luma plane (grey, R = G = B), using the
 * same contain, rotation and mirror mapping as `posePointToFrame`, so model output maps back to
 * the camera exactly as it does for the GPU resizer.
 */
export function lumaToModelInput(
  luma: Uint8Array,
  plane: { width: number; height: number; bytesPerRow: number },
  frame: { width: number; height: number; orientation: CameraOrientation; mirrored: boolean },
  size: number,
  videoRange: boolean,
): Uint8Array {
  'worklet';
  const out = new Uint8Array(size * size * 3);
  const { width, height, orientation, mirrored } = frame;
  // posePointToFrame is affine, so three points give the whole mapping.
  const origin = posePointToFrame({ x: 0, y: 0 }, width, height, orientation, mirrored, size);
  const right = posePointToFrame({ x: 1, y: 0 }, width, height, orientation, mirrored, size);
  const down = posePointToFrame({ x: 0, y: 1 }, width, height, orientation, mirrored, size);
  const ux = right.x - origin.x,
    uy = right.y - origin.y,
    vx = down.x - origin.x,
    vy = down.y - origin.y;
  const sx = plane.width / width,
    sy = plane.height / height;
  for (let j = 0; j < size; j++) {
    const v = (j + 0.5) / size;
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size;
      const fx = origin.x + u * ux + v * vx,
        fy = origin.y + u * uy + v * vy;
      let value = 0;
      // Contain padding maps outside the frame and stays black, as on the GPU.
      if (fx >= 0 && fy >= 0 && fx < width && fy < height) {
        const px = Math.min(plane.width - 1, Math.floor(fx * sx)),
          py = Math.min(plane.height - 1, Math.floor(fy * sy));
        value = luma[py * plane.bytesPerRow + px] ?? 0;
        if (videoRange) value = Math.max(0, Math.min(255, Math.round(((value - 16) * 255) / 219)));
      }
      const k = (j * size + i) * 3;
      out[k] = value;
      out[k + 1] = value;
      out[k + 2] = value;
    }
  }
  return out;
}

/** Model input for `frame` without the GPU resizer. Throws for frames without a readable luma plane. */
export function cpuModelInput(frame: Frame, size: number): ArrayBuffer {
  'worklet';
  const format = frame.pixelFormat;
  if (!frame.isPlanar || (format !== 'yuv-420-8-bit-full' && format !== 'yuv-420-8-bit-video'))
    throw new Error('CPU model input needs a YUV frame');
  const plane = frame.getPlanes()[0];
  if (!plane) throw new Error('Frame has no luma plane');
  return lumaToModelInput(
    new Uint8Array(plane.getPixelBuffer()),
    plane,
    {
      width: frame.width,
      height: frame.height,
      orientation: frame.orientation,
      mirrored: frame.isMirrored,
    },
    size,
    format === 'yuv-420-8-bit-video',
  ).buffer as ArrayBuffer;
}

/** 0 to 255 bytes as the 0 to 1 floats the strong object model reads. */
export function unitFloats(input: ArrayBuffer): ArrayBuffer {
  'worklet';
  const bytes = new Uint8Array(input);
  const out = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] / 255;
  return out.buffer as ArrayBuffer;
}
