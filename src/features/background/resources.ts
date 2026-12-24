import { loadTensorflowModel } from 'react-native-fast-tflite';
import { createResizer, isResizerAvailable } from 'react-native-vision-camera-resizer';
import { OBJECT_INPUT_SIZE, STRONG_ROWS, type ObjectModelKind } from './model';

const CONTRACTS = {
  strong: { dataType: 'float32', outputs: [`1,${STRONG_ROWS},6`] },
  fast: { dataType: 'uint8', outputs: ['1,25,4', '1,25', '1,25', '1'] },
} as const;

async function loadModel(kind: ObjectModelKind) {
  /* eslint-disable @typescript-eslint/no-require-imports -- Metro requires static bundled model assets. */
  const asset =
    kind === 'strong'
      ? require('../../../assets/models/dfine-m.tflite')
      : require('../../../assets/models/efficientdet-lite2.tflite');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const model = await loadTensorflowModel(asset, []);
  const { dataType, outputs } = CONTRACTS[kind],
    size = OBJECT_INPUT_SIZE[kind];
  if (
    model.inputs.length !== 1 ||
    model.inputs[0].dataType !== dataType ||
    model.inputs[0].shape.join(',') !== `1,${size},${size},3` ||
    model.outputs.length !== outputs.length ||
    model.outputs.some((o, i) => o.dataType !== 'float32' || o.shape.join(',') !== outputs[i])
  ) {
    model.dispose();
    throw new Error(`Unexpected ${kind} object model tensor contract`);
  }
  return model;
}

export async function loadObjectResources(preferred: ObjectModelKind = 'strong') {
  let kind = preferred;
  let model;
  try {
    model = await loadModel(kind);
  } catch (error) {
    if (kind === 'fast') throw error;
    // Too little memory for the strong model still leaves the fast one.
    kind = 'fast';
    model = await loadModel(kind);
  }
  const size = OBJECT_INPUT_SIZE[kind];
  // Phones without the Vulkan extensions get `resizer: null` and use the CPU fallback.
  let resizer = null;
  try {
    resizer = isResizerAvailable()
      ? await createResizer({
          width: size,
          height: size,
          channelOrder: 'rgb',
          dataType: CONTRACTS[kind].dataType,
          scaleMode: 'contain',
          pixelLayout: 'interleaved',
        })
      : null;
  } catch {
    // A native capability probe or resizer creation can also throw synchronously.
  }
  return { kind, model, resizer };
}
