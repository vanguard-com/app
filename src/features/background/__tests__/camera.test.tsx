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
it('runs objects once per second and expires stale lists', async () => {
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
  expect(native.model.runSync).toHaveBeenCalledTimes(1);
  expect(onFaces).not.toHaveBeenCalled();
  expect(result.current.objects).toEqual([]);
  act(() => {
    jest.advanceTimersByTime(100);
    process();
  });
  expect(native.model.runSync).toHaveBeenCalledTimes(2);
  expect(result.current.summary()).toContain('bottle on the left');
  act(() => jest.advanceTimersByTime(3000));
  expect(result.current.summary()).toContain('Checking');
  expect(result.current.objects).toEqual([]);
  expect(native.resized.dispose).toHaveBeenCalledTimes(2);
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

it('moves a phone that is slow twice in a row to the fast model and rests between checks', async () => {
  const native = resources(),
    rows = new Float32Array(1800);
  rows.set([0.1, 0.1, 0.5, 0.3, 39, 0.9]);
  const strong = {
    ...native,
    kind: 'strong',
    resizer: null,
    model: {
      runSync: jest.fn((_: ArrayBuffer[]) => {
        jest.setSystemTime(Date.now() + 1200);
        return [rows.buffer];
      }),
      dispose: jest.fn(),
    },
  };
  jest
    .mocked(loadObjectResources)
    .mockImplementation(
      async (kind) =>
        (kind === 'strong' ? strong : native) as unknown as Awaited<
          ReturnType<typeof loadObjectResources>
        >,
    );
  const { result, unmount } = renderHook(() =>
    useBackgroundCamera(camera, true, 'front', { width: 300, height: 300 }, jest.fn(), false),
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  const grey = {
    isPlanar: true,
    pixelFormat: 'yuv-420-8-bit-full',
    getPlanes: () => [
      { width: 300, height: 300, bytesPerRow: 300, getPixelBuffer: () => new ArrayBuffer(90000) },
    ],
  };
  act(() => {
    process(grey);
    jest.setSystemTime(Date.now() + 500);
    process(grey);
  });
  expect(strong.model.runSync).toHaveBeenCalledTimes(1);
  expect(strong.model.runSync.mock.calls[0][0][0].byteLength).toBe(640 * 640 * 3 * 4);
  expect(loadObjectResources).toHaveBeenCalledTimes(1);
  act(() => {
    jest.setSystemTime(Date.now() + 800);
    process(grey);
  });
  expect(strong.model.runSync).toHaveBeenCalledTimes(2);
  expect(result.current.summary()).toContain('bottle on the left');
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
  expect(loadObjectResources).toHaveBeenLastCalledWith('fast');
  unmount();
});
