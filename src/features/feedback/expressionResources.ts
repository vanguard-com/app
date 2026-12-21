import { loadTensorflowModel, type Tensor, type TfliteModel } from 'react-native-fast-tflite';

// Both models are extracted from the same pinned MediaPipe Face Landmarker task.
export interface ExpressionModels {
  mesh: TfliteModel;
  blends: TfliteModel;
}

function matches(tensors: Tensor[], shapes: string[]) {
  return (
    tensors.length === shapes.length &&
    tensors.every((t, i) => t.dataType === 'float32' && t.shape.join(',') === shapes[i])
  );
}

export async function loadExpressionModels(): Promise<ExpressionModels> {
  const mesh = await loadTensorflowModel(
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../../../assets/models/face_landmarks_detector.tflite'),
    [],
  );
  let blends: TfliteModel | undefined;
  try {
    if (
      !matches(mesh.inputs, ['1,256,256,3']) ||
      !matches(mesh.outputs, ['1,1,1,1434', '1,1,1,1', '1,1'])
    )
      throw new Error('Unexpected MediaPipe landmark model');
    blends = await loadTensorflowModel(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('../../../assets/models/face_blendshapes.tflite'),
      [],
    );
    if (!matches(blends.inputs, ['1,146,2']) || !matches(blends.outputs, ['52']))
      throw new Error('Unexpected MediaPipe blendshape model');
    return { mesh, blends };
  } catch (error) {
    mesh.dispose();
    blends?.dispose();
    throw error;
  }
}
