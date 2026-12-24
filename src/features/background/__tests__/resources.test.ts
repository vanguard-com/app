import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import strongMetadata from '../../../../assets/models/dfine-m.json';
import fastMetadata from '../../../../assets/models/efficientdet-lite2.json';
import { loadObjectResources } from '../resources';

const model = (dataType: string, size: number, outputs: number[][]) =>
  ({
    inputs: [{ dataType, shape: [1, size, size, 3] }],
    outputs: outputs.map((shape) => ({ dataType: 'float32', shape })),
    dispose: jest.fn(),
  }) as unknown as TfliteModel;
const strong = () => model('float32', 640, [[1, 300, 6]]);
const fast = () => model('uint8', 448, [[1, 25, 4], [1, 25], [1, 25], [1]]);
beforeEach(() => jest.mocked(loadTensorflowModel).mockReset());

it.each([
  ['dfine-m.tflite', strongMetadata],
  ['efficientdet-lite2.tflite', fastMetadata],
])('bundles the pinned %s', (name, { sha256, bytes }) => {
  const data = readFileSync('assets/models/' + name);
  expect(data.byteLength).toBe(bytes);
  expect(createHash('sha256').update(data).digest('hex')).toBe(sha256);
});
it('prefers the strong model and falls back when it cannot load or changed shape', async () => {
  const load = jest.mocked(loadTensorflowModel);
  load.mockResolvedValueOnce(strong());
  expect((await loadObjectResources()).kind).toBe('strong');
  load.mockRejectedValueOnce(new Error('out of memory')).mockResolvedValueOnce(fast());
  expect((await loadObjectResources()).kind).toBe('fast');
  const changed = model('float32', 640, [[1, 300, 7]]);
  load.mockResolvedValueOnce(changed).mockResolvedValueOnce(fast());
  expect((await loadObjectResources()).kind).toBe('fast');
  expect(changed.dispose).toHaveBeenCalledTimes(1);
});
it('reports a failure when the fast model cannot load either', async () => {
  jest.mocked(loadTensorflowModel).mockRejectedValue(new Error('missing'));
  await expect(loadObjectResources('fast')).rejects.toThrow('missing');
});
