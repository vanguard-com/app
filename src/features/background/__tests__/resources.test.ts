import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import largeMetadata from '../../../../assets/models/dfine-l.json';
import smallMetadata from '../../../../assets/models/dfine-s.json';
import roomsMetadata from '../../../../assets/models/dfine-rooms.json';
import fastMetadata from '../../../../assets/models/efficientdet-lite2.json';
import { loadObjectResources } from '../resources';

const model = (dataType: string, size: number, outputs: number[][]) =>
  ({
    inputs: [{ dataType, shape: [1, size, size, 3] }],
    outputs: outputs.map((shape) => ({ dataType: 'float32', shape })),
    dispose: jest.fn(),
  }) as unknown as TfliteModel;
const dfine = () => model('float32', 640, [[1, 300, 6]]);
const fast = () => model('uint8', 448, [[1, 25, 4], [1, 25], [1, 25], [1]]);
beforeEach(() => jest.mocked(loadTensorflowModel).mockReset());

it.each([
  ['dfine-l.tflite', largeMetadata],
  ['dfine-s.tflite', smallMetadata],
  ['dfine-rooms.tflite', roomsMetadata],
  ['efficientdet-lite2.tflite', fastMetadata],
])('bundles the pinned %s', (name, { sha256, bytes }) => {
  const data = readFileSync('assets/models/' + name);
  expect(data.byteLength).toBe(bytes);
  expect(createHash('sha256').update(data).digest('hex')).toBe(sha256);
});
it('prefers the large model and steps down when one cannot load or changed shape', async () => {
  const load = jest.mocked(loadTensorflowModel).mockResolvedValue(dfine()),
    full = new Error('out of memory');
  const rooms = () => load.mockResolvedValueOnce(dfine());
  load.mockResolvedValueOnce(dfine());
  rooms();
  expect((await loadObjectResources('large')).kind).toBe('large');
  load.mockRejectedValueOnce(full).mockResolvedValueOnce(dfine());
  rooms();
  expect((await loadObjectResources('large')).kind).toBe('small');
  load.mockRejectedValueOnce(full).mockRejectedValueOnce(full).mockResolvedValueOnce(fast());
  expect((await loadObjectResources('large')).kind).toBe('fast');
  const changed = model('float32', 640, [[1, 300, 7]]);
  load.mockResolvedValueOnce(changed).mockResolvedValueOnce(dfine());
  expect((await loadObjectResources('large')).kind).toBe('small');
  expect(changed.dispose).toHaveBeenCalledTimes(1);
});
it('adds the furniture model on all but the slowest phones, and works without it', async () => {
  const load = jest.mocked(loadTensorflowModel);
  load.mockResolvedValueOnce(dfine()).mockResolvedValueOnce(dfine());
  expect((await loadObjectResources('small')).rooms).toBeTruthy();
  load.mockResolvedValueOnce(dfine()).mockRejectedValueOnce(new Error('out of memory'));
  expect(await loadObjectResources('small')).toMatchObject({ kind: 'small', rooms: null });
  load.mockClear().mockResolvedValueOnce(fast());
  expect((await loadObjectResources('fast')).rooms).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
});
it('reports a failure when the fast model cannot load either', async () => {
  jest.mocked(loadTensorflowModel).mockRejectedValue(new Error('missing'));
  await expect(loadObjectResources('fast')).rejects.toThrow('missing');
});
