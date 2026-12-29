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
let checkTakes = 11000;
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
const frame = () =>
  ({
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
  }) as unknown as Frame;

it('gives a lighter model to a phone whose checks outlast the camera', async () => {
  jest.useFakeTimers();
  jest
    .mocked(loadObjectResources)
    .mockImplementation(
      async (kind = 'small') =>
        models[kind] as unknown as Awaited<ReturnType<typeof loadObjectResources>>,
    );
  const { rerender, unmount } = renderHook(
    ({ active }: { active: boolean }) =>
      useBackgroundCamera(camera, active, 'front', { width: 300, height: 300 }, jest.fn(), false),
    { initialProps: { active: true } },
  );
  await settle();
  // Android stops the camera while the model still runs, so each answer arrives for an old camera.
  for (const expected of ['small', 'fast']) {
    act(() => {
      jest.mocked(useFrameOutput).mock.calls.at(-1)![0]!.onFrame!(frame());
      rerender({ active: false });
    });
    act(() => jest.runAllTicks());
    rerender({ active: true });
    await settle();
    expect(loadObjectResources).toHaveBeenLastCalledWith(expected);
    wait(3000);
  }
  unmount();
  jest.useRealTimers();
});
