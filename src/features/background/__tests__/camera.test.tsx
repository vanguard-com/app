import { act, renderHook } from '@testing-library/react-native';
import { useFrameOutput, type CameraRef, type Frame } from 'react-native-vision-camera';
import { createFaceDetector } from 'react-native-vision-camera-face-detector';
import { loadObjectResources } from '../resources';
import { objectList, useBackgroundCamera } from '../useBackgroundCamera';
jest.mock('../resources', () => ({ loadObjectResources: jest.fn() }));
jest.mock('@/cues', () => ({
  cues: { say: jest.fn(() => true), clearCategory: jest.fn(), clearIds: jest.fn() },
}));
const camera = {
  current: {
    preview: {},
    convertCameraPointToViewPoint: (p: { x: number; y: number }) => ({
      x: p.x * 300,
      y: p.y * 300,
    }),
    convertViewPointToCameraPoint: (p: { x: number; y: number }) => ({
      x: p.x / 300,
      y: p.y / 300,
    }),
  } as unknown as CameraRef,
};
const metadata = {
  width: 300,
  height: 300,
  orientation: 'up',
  isMirrored: false,
  convertFramePointToCameraPoint: (p: { x: number; y: number }) => ({ x: p.x / 300, y: p.y / 300 }),
};
function process(extra: object = {}) {
  const frame = { ...metadata, dispose: jest.fn(), ...extra } as unknown as Frame;
  jest.mocked(useFrameOutput).mock.calls.at(-1)![0]!.onFrame!(frame);
  jest.runAllTicks();
  return frame;
}
function resources() {
  const boxes = new Float32Array(100);
  boxes.set([0.1, 0.1, 0.5, 0.3]);
  const classes = new Float32Array(25);
  classes[0] = 43;
  const scores = new Float32Array(25);
  scores[0] = 0.9;
  const resized = {
    getPixelBuffer: () => new Uint8Array(448 * 448 * 3).buffer,
    dispose: jest.fn(),
  };
  return {
    kind: 'fast',
    model: {
      runSync: jest.fn(() => [
        boxes.buffer,
        classes.buffer,
        scores.buffer,
        new Float32Array([1]).buffer,
      ]),
      dispose: jest.fn(),
    },
    resizer: { resize: jest.fn(() => resized), dispose: jest.fn() },
    resized,
  };
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(1000);
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());
it('lists a sure object at once, then checks once per second and expires stale lists', async () => {
  const native = resources(),
    onFaces = jest.fn();
  jest
    .mocked(loadObjectResources)
    .mockResolvedValue(native as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
  const { result, unmount } = renderHook(() =>
    useBackgroundCamera(camera, true, 'front', { width: 300, height: 300 }, onFaces, false),
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  act(() => {
    process();
    for (let i = 0; i < 9; i++) {
      jest.advanceTimersByTime(100);
      process();
    }
  });
  // The first 2 checks are half a second apart.
  expect(native.model.runSync).toHaveBeenCalledTimes(2);
  expect(onFaces).not.toHaveBeenCalled();
  expect(result.current.objects).toHaveLength(1);
  act(() => {
    jest.advanceTimersByTime(100);
    process();
  });
  expect(native.model.runSync).toHaveBeenCalledTimes(3);
  expect(result.current.summary()).toContain('bottle on the right');
  act(() => jest.advanceTimersByTime(3000));
  expect(result.current.summary()).toContain('Checking');
  expect(result.current.objects).toEqual([]);
  expect(native.resized.dispose).toHaveBeenCalledTimes(3);
  unmount();
});
it('releases frames on inference errors and stops analysis when inactive', async () => {
  const native = resources();
  native.model.runSync.mockImplementation(() => {
    throw new Error('bad model');
  });
  jest
    .mocked(loadObjectResources)
    .mockResolvedValue(native as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
  const { result, rerender, unmount } = renderHook(
    ({ active }: { active: boolean }) =>
      useBackgroundCamera(camera, active, 'front', { width: 300, height: 300 }, jest.fn(), false),
    { initialProps: { active: true } },
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  let frame!: Frame;
  act(() => {
    frame = process();
  });
  expect(frame.dispose).toHaveBeenCalledTimes(1);
  expect(native.resized.dispose).toHaveBeenCalledTimes(1);
  expect(result.current.status).toBe('ready');
  expect(result.current.summary()).toContain('Checking');
  const resolution = jest.mocked(useFrameOutput).mock.calls.at(-1)![0]!.targetResolution;
  rerender({ active: false });
  expect(jest.mocked(useFrameOutput).mock.calls.at(-1)![0]!.targetResolution).toBe(resolution);
  act(() => {
    jest.advanceTimersByTime(1000);
    frame = process();
  });
  expect(native.model.runSync).toHaveBeenCalledTimes(1);
  expect(frame.dispose).toHaveBeenCalledTimes(1);
  unmount();
});
it('runs face tracking alone without loading the scene model or reporting lighting', async () => {
  const faces = jest.fn(),
    light = jest.fn();
  const { unmount } = renderHook(() =>
    useBackgroundCamera(camera, true, 'front', { width: 300, height: 300 }, faces, true, light),
  );
  await act(async () => {
    for (let i = 0; i < 14; i++) {
      jest.advanceTimersByTime(100);
      process();
    }
  });
  expect(faces).toHaveBeenCalledTimes(14);
  expect(loadObjectResources).not.toHaveBeenCalled();
  expect(light).not.toHaveBeenCalled();
  unmount();
});
it('qualifies a tentative phone detection instead of confidently mistaking a remote', () => {
  const device = {
    box: { x: 0.2, y: 0.2, width: 0.1, height: 0.3 },
    label: 'cell phone',
    score: 0.74,
    id: 1,
    first: 0,
    last: 1000,
    seen: 2,
  };
  expect(objectList([device], null)).toContain('possible phone or remote');
});

it('announces a second visible face when the object detector misses the person', async () => {
  const native = resources();
  jest
    .mocked(loadObjectResources)
    .mockResolvedValue(native as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
  const { result, unmount } = renderHook(() =>
    useBackgroundCamera(camera, true, 'front', { width: 300, height: 300 }, jest.fn(), false),
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  const detector = jest.mocked(createFaceDetector).mock.results.at(-1)!.value;
  const presenter = { trackingId: 1, bounds: { x: 0.35, y: 0.2, width: 0.32, height: 0.42 } };
  detector.detectFaces.mockReturnValue([
    presenter,
    { trackingId: 2, bounds: { x: 0.82, y: 0.2, width: 0.12, height: 0.16 } },
  ]);
  act(() => {
    process();
  });
  expect(result.current.summary()).not.toContain('person');
  act(() => {
    jest.advanceTimersByTime(1000);
    process();
  });
  expect(result.current.summary()).toContain('person on the right');
  expect(result.current.summary()).not.toContain('person in the centre');
  detector.detectFaces.mockReturnValue([presenter]);
  act(() => {
    jest.advanceTimersByTime(3000);
    process();
  });
  expect(result.current.summary()).not.toContain('person');
  unmount();
});

it.each([
  ['front', false],
  ['back', true],
] as const)('on the %s camera, naming the main person is %s', async (facing, named) => {
  const native = resources();
  jest
    .mocked(loadObjectResources)
    .mockResolvedValue(native as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
  native.model.runSync.mockReturnValue([
    new Float32Array([0.1, 0.3, 1, 0.7, ...Array(96).fill(0)]).buffer,
    new Float32Array(25).buffer,
    new Float32Array([0.9, ...Array(24).fill(0)]).buffer,
    new Float32Array([1]).buffer,
  ]);
  const { result, unmount } = renderHook(() =>
    useBackgroundCamera(camera, true, facing, { width: 300, height: 300 }, jest.fn(), false),
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  jest
    .mocked(createFaceDetector)
    .mock.results.at(-1)!
    .value.detectFaces.mockReturnValue([
      { trackingId: 1, bounds: { x: 0.4, y: 0.15, width: 0.2, height: 0.25 } },
    ]);
  act(() => {
    process();
  });
  expect(result.current.summary().includes('person in the centre')).toBe(named);
  unmount();
});

async function startBackground(native: ReturnType<typeof resources>, failLoad = false) {
  const loader = jest.mocked(loadObjectResources);
  if (failLoad) loader.mockRejectedValueOnce(new Error('temporary load failure'));
  loader.mockResolvedValue(native as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
  const hook = renderHook(() =>
    useBackgroundCamera(camera, true, 'front', { width: 300, height: 300 }, jest.fn(), false),
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  return hook;
}
function nextFrame(extra: object = {}) {
  act(() => {
    jest.advanceTimersByTime(1000);
    process(extra);
  });
}
it('recovers the displayed and spoken list after repeated failures, without publishing an empty reading', async () => {
  const native = resources();
  const { result, unmount } = await startBackground(native);
  nextFrame();
  nextFrame();
  expect(result.current.summary()).toContain('bottle');
  const fail = () => {
    throw new Error('temporary frame error');
  };
  native.model.runSync
    .mockImplementationOnce(fail)
    .mockImplementationOnce(fail)
    .mockImplementationOnce(fail);
  nextFrame();
  expect(result.current.summary()).toContain('bottle');
  nextFrame();
  nextFrame();
  expect(result.current.status).toBe('unavailable');
  expect(result.current.summary()).toContain('Live object check paused');
  nextFrame();
  nextFrame();
  expect(result.current.status).toBe('ready');
  expect(result.current.summary()).toContain('bottle');
  unmount();
});
it('says left and right for a sideways iPhone frame', async () => {
  const native = resources();
  const [boxes, , scores] = native.model.runSync().map((b) => new Float32Array(b));
  scores[0] = 0.95;
  // ymin, xmin, ymax, xmax: beside the face at mid height, on the left of the unmirrored picture.
  boxes.set([0.4, 0.2, 0.6, 0.3]);
  const { result, unmount } = await startBackground(native);
  const sideways = { width: 640, height: 480, orientation: 'left' };
  nextFrame(sideways);
  nextFrame(sideways);
  expect(result.current.summary()).toContain('bottle on the right');
  unmount();
});
it('uses the CPU when a GPU frame fails and keeps objects when the light map fails', async () => {
  const native = resources();
  const { result, unmount } = await startBackground(native);
  native.resizer.resize.mockImplementation(() => {
    throw new Error('GPU busy');
  });
  const yuv = {
    isPlanar: true,
    pixelFormat: 'yuv-420-8-bit-full',
    getPlanes: () => [
      {
        width: 300,
        height: 300,
        bytesPerRow: 300,
        getPixelBuffer: () => new Uint8Array(90000).fill(64).buffer,
      },
    ],
  };
  // No convertCameraPointToFramePoint on this frame, so light sampling fails.
  nextFrame(yuv);
  nextFrame(yuv);
  expect(native.model.runSync).toHaveBeenCalledTimes(2);
  expect(result.current.summary()).toContain('bottle');
  expect(result.current.status).toBe('ready');
  unmount();
});
it('retries transient model loading errors and does not mistake them for an empty scene', async () => {
  const native = resources();
  const { result, unmount } = await startBackground(native, true);
  expect(result.current.status).toBe('loading');
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(loadObjectResources).toHaveBeenCalledTimes(2);
  nextFrame();
  nextFrame();
  expect(result.current.summary()).toContain('bottle');
  unmount();
});
it('loads the model again by itself when it keeps failing', async () => {
  const bad = resources(),
    good = resources();
  bad.model.runSync.mockImplementation(() => {
    throw new Error('model stopped');
  });
  const { result, unmount } = await startBackground(bad);
  jest
    .mocked(loadObjectResources)
    .mockResolvedValue(good as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
  for (let i = 0; i < 3; i++) nextFrame();
  expect(result.current.summary()).toContain('Trying again');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(4100);
  });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });
  expect(loadObjectResources).toHaveBeenCalledTimes(2);
  nextFrame();
  nextFrame();
  expect(result.current.summary()).toContain('bottle');
  unmount();
});
it('does not start a new load on every quick switch', async () => {
  const native = resources();
  const loader = jest.mocked(loadObjectResources);
  let finish = (_value: Awaited<ReturnType<typeof loadObjectResources>>) => {};
  loader.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  const hook = renderHook(
    ({ active }: { active: boolean }) =>
      useBackgroundCamera(camera, active, 'front', { width: 300, height: 300 }, jest.fn(), false),
    { initialProps: { active: true } },
  );
  for (let i = 0; i < 11; i++) {
    hook.rerender({ active: i % 2 === 1 });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
  }
  hook.rerender({ active: true });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(50);
  });
  expect(loader).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish(native as unknown as Awaited<ReturnType<typeof loadObjectResources>>);
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(loader).toHaveBeenCalledTimes(1);
  expect(native.model.dispose).not.toHaveBeenCalled();
  nextFrame();
  nextFrame();
  expect(hook.result.current.summary()).toContain('bottle');
  hook.unmount();
});

it('moves to a lighter model at once when a model never answers', async () => {
  const native = resources(),
    broken = { ...resources(), kind: 'small' };
  broken.model.runSync.mockImplementation(() => {
    throw new Error('Input tensor lacks data');
  });
  const loader = jest.mocked(loadObjectResources);
  loader.mockResolvedValueOnce(
    broken as unknown as Awaited<ReturnType<typeof loadObjectResources>>,
  );
  const { result, unmount } = await startBackground(native);
  for (let i = 0; i < 3; i++) nextFrame();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(50);
  });
  expect(loader.mock.calls.at(-1)![0]).toBe('fast');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(50);
  });
  expect(result.current.status).toBe('ready');
  nextFrame();
  nextFrame();
  expect(result.current.summary()).toContain('bottle');
  unmount();
});
it('reports a broken or slow failing model instead of an empty room', async () => {
  const native = resources();
  const { result, unmount } = await startBackground(native);
  native.model.runSync.mockImplementation(() => {
    // An overloaded phone can take seconds before it fails.
    jest.setSystemTime(Date.now() + 2500);
    return [];
  });
  for (let i = 0; i < 3; i++) nextFrame();
  expect(result.current.status).toBe('unavailable');
  expect(result.current.summary()).toContain('Trying again');
  unmount();
});
