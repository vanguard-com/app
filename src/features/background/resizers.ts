import {
  createResizer,
  isResizerAvailable,
  type Resizer,
} from 'react-native-vision-camera-resizer';

const kept = new Map<string, Promise<Resizer | null>>();

/**
 * One GPU resizer per input shape for the whole app, never disposed. On Android each one opens its own Vulkan
 * device. Closing one and opening another while others run crashed the emulator twice at the same point.
 * Resolves to null on phones without the Vulkan extensions, which use the CPU fallback.
 */
export function sharedResizer(size: number, dataType: 'uint8' | 'float32') {
  const key = `${size}.${dataType}`;
  const found = kept.get(key);
  if (found) return found;
  const made = (async () => {
    try {
      if (isResizerAvailable())
        return await createResizer({
          width: size,
          height: size,
          channelOrder: 'rgb',
          dataType,
          scaleMode: 'contain',
          pixelLayout: 'interleaved',
        });
    } catch {
      // The capability probe or the creation can throw. The next load may try again.
    }
    return null;
  })();
  kept.set(key, made);
  made.then((resizer) => {
    if (!resizer) kept.delete(key);
  });
  return made;
}
