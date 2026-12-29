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
const models = { large: fake('large'), small: fake('small'), fast: fake('fast') };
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
      async (kind = 'small') =>
        models[kind] as unknown as Awaited<ReturnType<typeof loadObjectResources>>,
    );
});
afterAll(() => jest.useRealTimers());

const nextCheck = async (ms: number) => {
  wait(ms);
  check();
  await settle();
};
it('answers with small first, then moves up to large without a break on a quick phone', async () => {
  checkTakes = 300;
  const { result, unmount } = await start();
  expect(loadObjectResources).toHaveBeenLastCalledWith('small');
  check();
  // One sure check is enough for a list.
  expect(result.current.summary()).toContain('bottle on the right');
  expect(models.small.model.runSync.mock.calls[0][0][0].byteLength).toBe(640 * 640 * 3 * 4);
  let ready!: () => void;
  jest.mocked(loadObjectResources).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        ready = () =>
          resolve(models.large as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
      }),
  );
  await nextCheck(500);
  expect(loadObjectResources).toHaveBeenLastCalledWith('large');
  // Small keeps the list alive while large loads.
  await nextCheck(1000);
  expect(models.small.model.runSync).toHaveBeenCalledTimes(3);
  expect(result.current.status).toBe('ready');
  expect(result.current.summary()).toContain('bottle');
  await act(async () => ready());
  await nextCheck(1000);
  expect(models.large.model.runSync).toHaveBeenCalledTimes(1);
  expect(result.current.speed().kind).toBe('large');
  unmount();
});
it('returns to small when large is slow, reuses it, and never tries large again', async () => {
  checkTakes = 1700;
  const { unmount } = await start();
  expect(loadObjectResources).toHaveBeenLastCalledWith('large');
  await nextCheck(0);
  await nextCheck(3500);
  expect(loadObjectResources).toHaveBeenLastCalledWith('small');
  checkTakes = 300;
  const calls = jest.mocked(loadObjectResources).mock.calls.length;
  for (let i = 0; i < 4; i++) await nextCheck(2500);
  expect(loadObjectResources).toHaveBeenCalledTimes(calls);
  unmount();
});
it('moves the slowest phones to fast and remembers it', async () => {
  checkTakes = 1700;
  const { unmount } = await start();
  await nextCheck(0);
  await nextCheck(3500);
  expect(loadObjectResources).toHaveBeenLastCalledWith('fast');
  unmount();
  const again = await start();
  expect(loadObjectResources).toHaveBeenLastCalledWith('fast');
  again.unmount();
});
