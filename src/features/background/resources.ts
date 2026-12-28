import { loadTensorflowModel } from 'react-native-fast-tflite';
import { createResizer, isResizerAvailable } from 'react-native-vision-camera-resizer';
import { DFINE_ROWS, LIGHTER_MODEL, OBJECT_INPUT_SIZE, type ObjectModelKind } from './model';

const DFINE = { dataType: 'float32', outputs: [`1,${DFINE_ROWS},6`] } as const;
const CONTRACTS = {
  large: DFINE,
  small: DFINE,
  fast: { dataType: 'uint8', outputs: ['1,25,4', '1,25', '1,25', '1'] },
} as const;

async function loadModel(kind: ObjectModelKind | 'rooms') {
  /* eslint-disable @typescript-eslint/no-require-imports -- Metro requires static bundled model assets. */
  const asset =
    kind === 'large'
      ? require('../../../assets/models/dfine-l.tflite')
      : kind === 'small'
        ? require('../../../assets/models/dfine-s.tflite')
        : kind === 'rooms'
          ? require('../../../assets/models/dfine-rooms.tflite')
          : require('../../../assets/models/efficientdet-lite2.tflite');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const model = await loadTensorflowModel(asset, []);
  const { dataType, outputs } = kind === 'rooms' ? DFINE : CONTRACTS[kind],
    size = OBJECT_INPUT_SIZE[kind === 'rooms' ? 'small' : kind];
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

/** Too little memory for one model still leaves the lighter ones. */
async function loadFirst(
  kind: ObjectModelKind,
): Promise<{ kind: ObjectModelKind; model: Awaited<ReturnType<typeof loadModel>> }> {
  try {
    return { kind, model: await loadModel(kind) };
  } catch (error) {
    const lighter = LIGHTER_MODEL[kind];
    if (!lighter) throw error;
    return loadFirst(lighter);
  }
}

export async function loadObjectResources(preferred: ObjectModelKind = 'large') {
  const { kind, model } = await loadFirst(preferred);
  // Names furniture and decor. The slowest phones, and any that cannot fit it, go without.
  const rooms = kind === 'fast' ? null : await loadModel('rooms').catch(() => null);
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
  return { kind, model, rooms, resizer };
}
