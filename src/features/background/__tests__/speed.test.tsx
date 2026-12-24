import { act, renderHook } from '@testing-library/react-native';
import { useFrameOutput, type CameraRef, type Frame } from 'react-native-vision-camera';
import type { ObjectModelKind } from '../model';
import { loadObjectResources } from '../resources';
import { useBackgroundCamera } from '../useBackgroundCamera';
// Each phone's model is remembered until the app closes, so these cases need a file of their own.
jest.mock('../resources', () => ({ loadObjectResources: jest.fn() }));
jest.mock('@/cues', () => ({
  cues: { say: jest.fn(() => true), clearCategory: jest.fn(), clearIds: jest.fn() },
}));
const scale = (by: number) => (p: { x: number; y: number }) => ({ x: p.x * by, y: p.y * by });
const camera = {
  current: {
    preview: {},
    convertCameraPointToViewPoint: scale(300),
    convertViewPointToCameraPoint: scale(1 / 300),
  } as unknown as CameraRef,
};
const wait = (ms: number) => jest.setSystemTime(Date.now() + ms);
const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(0);
  });
let checkTakes = 0;
const fake = (kind: ObjectModelKind) => {
  const rows = new Float32Array(1800);
  rows.set([0.1, 0.1, 0.5, 0.3, 39, 0.9]);
  return {
    kind,
    resizer: null,
    model: {
      runSync: jest.fn((_: ArrayBuffer[]) => {
        wait(checkTakes);
        return [rows.buffer];
      }),
      dispose: jest.fn(),
    },
  };
};
const models = { large: fake('large'), medium: fake('medium'), fast: fake('fast') };
function check() {
  act(() => {
    const frame = {
      width: 300,
      height: 300,
      orientation: 'up',
      isMirrored: false,
      convertFramePointToCameraPoint: scale(1 / 300),
      isPlanar: true,
      pixelFormat: 'yuv-420-8-bit-full',
      getPlanes: () => [
        { width: 300, height: 300, bytesPerRow: 300, getPixelBuffer: () => new ArrayBuffer(90000) },
      ],
      dispose: jest.fn(),
    } as unknown as Frame;
    jest.mocked(useFrameOutput).mock.calls.at(-1)![0]!.onFrame!(frame);
    jest.runAllTicks();
  });
}
async function start() {
  const hook = renderHook(() =>
    useBackgroundCamera(camera, true, 'front', { width: 300, height: 300 }, jest.fn(), false),
  );
  await settle();
  return hook;
}
beforeAll(() => {
  jest.useFakeTimers();
  jest
    .mocked(loadObjectResources)
    .mockImplementation(
      async (kind = 'large') =>
        models[kind] as unknown as Awaited<ReturnType<typeof loadObjectResources>>,
    );
});
afterAll(() => jest.useRealTimers());

it('keeps large and its object list on a phone that needs just under a second', async () => {
  checkTakes = 900;
  const { result, unmount } = await start();
  check();
  wait(500);
  check();
  expect(models.large.model.runSync).toHaveBeenCalledTimes(1);
  expect(models.large.model.runSync.mock.calls[0][0][0].byteLength).toBe(640 * 640 * 3 * 4);
  wait(400);
  check();
  expect(models.large.model.runSync).toHaveBeenCalledTimes(2);
  // The next result arrives 2,700 ms after the frame behind this one.
  wait(1750);
  act(() => {
    jest.advanceTimersByTime(0);
  });
  expect(result.current.summary()).toContain('bottle on the left');
  expect(loadObjectResources).toHaveBeenCalledTimes(1);
  unmount();
});
it('moves a slow phone from large to medium to fast and remembers it', async () => {
  checkTakes = 1200;
  const { unmount } = await start();
  check();
  wait(1300);
  check();
  await settle();
  expect(loadObjectResources).toHaveBeenLastCalledWith('medium');
  await settle();
  wait(1300);
  check();
  expect(loadObjectResources).toHaveBeenLastCalledWith('medium');
  wait(1300);
  check();
  await settle();
  expect(loadObjectResources).toHaveBeenLastCalledWith('fast');
  expect(models.medium.model.runSync).toHaveBeenCalledTimes(2);
  unmount();
  const calls = jest.mocked(loadObjectResources).mock.calls.length;
  const again = await start();
  expect(loadObjectResources).toHaveBeenCalledTimes(calls + 1);
  expect(loadObjectResources).toHaveBeenLastCalledWith('fast');
  again.unmount();
});
