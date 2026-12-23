import { loadTensorflowModel } from 'react-native-fast-tflite';
import { createResizer, isResizerAvailable } from 'react-native-vision-camera-resizer';
import { OBJECT_INPUT_SIZE } from './model';

export async function loadObjectResources() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro requires a static bundled model asset.
  const asset = require('../../../assets/models/efficientdet-lite2.tflite');
  const model = await loadTensorflowModel(asset, []);
  const shapes = ['1,25,4', '1,25', '1,25', '1'];
  if (
    model.inputs.length !== 1 ||
    model.inputs[0].dataType !== 'uint8' ||
    model.inputs[0].shape.join(',') !== `1,${OBJECT_INPUT_SIZE},${OBJECT_INPUT_SIZE},3` ||
    model.outputs.length !== 4 ||
    model.outputs.some((o, i) => o.dataType !== 'float32' || o.shape.join(',') !== shapes[i])
  ) {
    model.dispose();
    throw new Error('Unexpected EfficientDet tensor contract');
  }
  // Phones without the Vulkan extensions get `resizer: null` and use the CPU fallback.
  let resizer = null;
  try {
    resizer = isResizerAvailable()
      ? await createResizer({
          width: OBJECT_INPUT_SIZE,
          height: OBJECT_INPUT_SIZE,
          channelOrder: 'rgb',
          dataType: 'uint8',
          scaleMode: 'contain',
          pixelLayout: 'interleaved',
        })
      : null;
  } catch {
    // A native capability probe or resizer creation can also throw synchronously.
  }
  return { model, resizer };
}
