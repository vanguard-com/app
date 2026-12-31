import { createResizer, isResizerAvailable } from 'react-native-vision-camera-resizer';

import { sharedResizer } from '../resizers';

it('opens one resizer per input shape, keeps it, and tries again after a failure', async () => {
  const available = jest.mocked(isResizerAvailable),
    create = jest.mocked(createResizer);
  available.mockReturnValue(false);
  expect(await sharedResizer(640, 'float32')).toBeNull();
  expect(create).not.toHaveBeenCalled();
  available.mockReturnValue(true);
  create.mockRejectedValueOnce(new Error('no device'));
  expect(await sharedResizer(640, 'float32')).toBeNull();
  create.mockImplementation(
    async (options) => ({ options }) as unknown as Awaited<ReturnType<typeof createResizer>>,
  );
  const [first, second] = await Promise.all([
    sharedResizer(640, 'float32'),
    sharedResizer(640, 'float32'),
  ]);
  expect(first).toBe(second);
  expect(await sharedResizer(640, 'float32')).toBe(first);
  expect(await sharedResizer(192, 'uint8')).not.toBe(first);
  expect(create).toHaveBeenCalledTimes(3);
});
