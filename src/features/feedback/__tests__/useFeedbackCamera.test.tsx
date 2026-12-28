import { act, renderHook } from '@testing-library/react-native';
import { useFrameOutput, type CameraRef, type Frame } from 'react-native-vision-camera';
import { createFaceDetector } from 'react-native-vision-camera-face-detector';

import { cues } from '@/cues';
import { strings } from '@/i18n';
import { useSettings } from '@/store/settingsStore';

import { loadExpressionModels, type ExpressionModels } from '../expressionResources';
import { loadPoseResources } from '../poseResources';
import { useFeedbackCamera } from '../useFeedbackCamera';

const mockPending: ((error: Error) => void)[] = [];
/** Still loading for the whole test. Ended afterwards, because all models share one queue. */
const mockNeverLoads = () =>
  new Promise<never>((_resolve, reject) => {
    mockPending.push(reject);
  });
afterEach(async () => {
  mockPending.splice(0).forEach((reject) => reject(new Error('test over')));
  for (let i = 0; i < 20; i++) await Promise.resolve();
});
jest.mock('../expressionResources', () => ({
  loadExpressionModels: jest.fn(() => mockNeverLoads()),
}));
jest.mock('../poseResources', () => ({ loadPoseResources: jest.fn() }));

jest.mock('@/cues', () => ({
  cues: { say: jest.fn(() => true), clearCategory: jest.fn(), clearIds: jest.fn() },
}));
const camera = {
  current: {
    preview: {},
    convertCameraPointToViewPoint: (p: { x: number; y: number }) => ({
      x: p.x * 100,
      y: p.y * 100,
    }),
  } as unknown as CameraRef,
};

describe('feedback camera integration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(1000);
    jest.clearAllMocks();
    useSettings.getState().reset();
    useSettings.getState().update({ liveFeedback: true });
    useSettings.getState().setFeedback('posture', false);
  });
  afterEach(() => jest.useRealTimers());
  function process(extra: Partial<Frame> = {}) {
    const frame = { dispose: jest.fn(), ...extra } as unknown as Frame;
    jest.mocked(useFrameOutput).mock.calls.at(-1)![0]!.onFrame!(frame);
    jest.runAllTicks();
    return frame;
  }
  it('only loads detailed models in Feedback with expression enabled', async () => {
    useSettings.getState().setFeedback('expression', false);
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'front', { width: 100, height: 100 }),
    );
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(loadExpressionModels).not.toHaveBeenCalled();
    jest.mocked(loadExpressionModels).mockRejectedValueOnce(new Error('unavailable'));
    act(() => useSettings.getState().setFeedback('expression', true));
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(result.current.limited).toBe(true);
    expect(result.current.canTeach).toBe(false);
    expect(cues.say).toHaveBeenCalledWith(expect.objectContaining({ id: 'feedback.basic' }));
    unmount();
  });
  it('reads the main face through every model, ignores people behind it and falls back on failures', async () => {
    const xyz = new Float32Array(1434);
    xyz.set([96, 100], 468 * 3);
    xyz.set([160, 100], 473 * 3);
    const scores = new Float32Array(52);
    scores[21] = scores[22] = 0.85;
    const mesh = jest.fn(() => [xyz.buffer, new Float32Array([10]).buffer]);
    const blends = jest.fn(() => [scores.buffer]);
    jest.mocked(loadExpressionModels).mockResolvedValueOnce({
      mesh: { runSync: mesh },
      blends: { runSync: blends },
      looks: { runSync: () => [new Float32Array([0, 0, 0, 0, 0, 0, 1]).buffer] },
      emotions: { runSync: () => [new Float32Array(8).buffer] },
    } as unknown as ExpressionModels);
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'front', { width: 100, height: 100 }),
    );
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(result.current.canTeach).toBe(true);
    const detector = jest.mocked(createFaceDetector).mock.results.at(-1)!.value;
    const subject = {
      bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
      trackingId: 11,
      yawAngle: 0,
      pitchAngle: 0,
      rollAngle: 0,
      smilingProbability: 0.1,
      landmarks: {
        LEFT_EYE: { x: 0.625, y: 0.39 },
        RIGHT_EYE: { x: 0.375, y: 0.39 },
        NOSE_BASE: { x: 0.5, y: 0.5 },
      },
    };
    detector.detectFaces.mockReturnValue([subject]);
    const frame = {
      width: 256,
      height: 256,
      isPlanar: true,
      pixelFormat: 'yuv-420-8-bit-full',
      convertCameraPointToFramePoint: ({ x, y }: { x: number; y: number }) => ({
        x: x * 256,
        y: y * 256,
      }),
      getPlanes: () => [
        {
          width: 256,
          height: 256,
          bytesPerRow: 256,
          getPixelBuffer: () => new Uint8Array(256 * 256).buffer,
        },
      ],
    } as unknown as Partial<Frame>;
    const tick = () =>
      act(() => {
        jest.advanceTimersByTime(200);
        process(frame);
      });
    for (let i = 0; i < 4; i++) tick();
    expect(result.current.observation.movement).toBe('wide');
    act(() => result.current.teach());
    expect(result.current.teaching).toBe(strings.feedback.teachSteps.relax);
    detector.detectFaces.mockReturnValue([]);
    tick();
    expect(result.current.observation.movement).toBeUndefined();
    expect(mesh).toHaveBeenCalledTimes(4);
    expect(blends).toHaveBeenCalledTimes(4);
    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(result.current.teaching).toBeNull();
    expect(cues.say).toHaveBeenCalledWith(expect.objectContaining({ id: 'feedback.teach.failed' }));
    detector.detectFaces.mockReturnValue([subject]);
    mesh.mockImplementationOnce(() => {
      throw new Error('inference failed');
    });
    tick();
    expect(result.current.limited).toBe(true);
    expect(result.current.observation.smiling).toBe(false);
    tick();
    expect(mesh).toHaveBeenCalledTimes(5);
    unmount();
  });
  it('suggests Teach my face once, on the front camera only', async () => {
    jest.mocked(loadExpressionModels).mockResolvedValue({
      mesh: {},
      blends: {},
      looks: {},
      emotions: {},
    } as unknown as ExpressionModels);
    useSettings.getState().update({ teachOffered: false, taughtFace: null });
    jest.mocked(cues.say).mockClear().mockReturnValue(true);
    const offers = () =>
      jest.mocked(cues.say).mock.calls.filter(([cue]) => cue.id === 'feedback.teach.offer').length;
    const open = async (facing: 'front' | 'back') => {
      const { unmount } = renderHook(() =>
        useFeedbackCamera(camera, true, facing, { width: 100, height: 100 }),
      );
      await act(async () => {
        jest.advanceTimersByTime(0);
      });
      act(() => {
        jest.advanceTimersByTime(9000);
      });
      unmount();
    };
    await open('back');
    expect(offers()).toBe(0);
    await open('front');
    await open('front');
    expect(offers()).toBe(1);
    jest.mocked(loadExpressionModels).mockImplementation(() => mockNeverLoads());
  });
  it('teaches each look by voice, saves it, uses it on the front camera only and can stop', async () => {
    const xyz = new Float32Array(1434);
    xyz.set([96, 100], 468 * 3);
    xyz.set([160, 100], 473 * 3);
    let scores = new Float32Array(52);
    // Too subtle for the shared limits.
    const pose = (...raised: number[]) => {
      scores = new Float32Array(52);
      for (const i of raised) scores[i] = 0.3;
    };
    jest.mocked(loadExpressionModels).mockResolvedValue({
      mesh: { runSync: () => [xyz.buffer, new Float32Array([10]).buffer] },
      blends: { runSync: () => [scores.buffer] },
      looks: { runSync: () => [new Float32Array([0, 0, 0, 0, 0, 0, 1]).buffer] },
      emotions: { runSync: () => [new Float32Array(8).buffer] },
    } as unknown as ExpressionModels);
    const { result, rerender, unmount } = renderHook(
      ({ facing }: { facing: 'front' | 'back' }) =>
        useFeedbackCamera(camera, true, facing, { width: 100, height: 100 }),
      { initialProps: { facing: 'front' } },
    );
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    const show = () =>
      jest
        .mocked(createFaceDetector)
        .mock.results.at(-1)!
        .value.detectFaces.mockReturnValue([
          {
            bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
            trackingId: 11,
            yawAngle: 0,
            pitchAngle: 0,
            rollAngle: 0,
            smilingProbability: 0.1,
            landmarks: {
              LEFT_EYE: { x: 0.625, y: 0.39 },
              RIGHT_EYE: { x: 0.375, y: 0.39 },
              NOSE_BASE: { x: 0.5, y: 0.5 },
            },
          },
        ]);
    const frame = {
      width: 256,
      height: 256,
      isPlanar: true,
      pixelFormat: 'yuv-420-8-bit-full',
      convertCameraPointToFramePoint: ({ x, y }: { x: number; y: number }) => ({
        x: x * 256,
        y: y * 256,
      }),
      getPlanes: () => [
        {
          width: 256,
          height: 256,
          bytesPerRow: 256,
          getPixelBuffer: () => new Uint8Array(256 * 256).buffer,
        },
      ],
    } as unknown as Partial<Frame>;
    const watch = (ticks: number) => {
      for (let i = 0; i < ticks; i++)
        act(() => {
          jest.advanceTimersByTime(200);
          process(frame);
        });
    };
    const heard = () =>
      act(() => {
        jest.mocked(cues.say).mock.calls.at(-1)![0].onFinished!();
        jest.advanceTimersByTime(0);
      });
    show();
    const steps = strings.feedback.teachSteps;
    act(() => result.current.teach());
    // Nothing is measured until the instruction has been heard.
    watch(20);
    expect(result.current.teaching).toBe(steps.relax);
    heard();
    watch(15);
    expect(result.current.teaching).toBe(steps.sad);
    // Holding the same relaxed face asks once for a stronger look.
    heard();
    watch(15);
    expect(result.current.teaching).toBe(strings.feedback.teachAgain(steps.sad));
    for (const [raised, following] of [
      [[3, 30, 31], steps.scared],
      [[21, 22, 46], steps.angry],
      [[1, 2, 50], steps.surprised],
      [[4, 5, 25], null],
    ] as const) {
      heard();
      pose(...raised);
      watch(15);
      expect(result.current.teaching).toBe(following);
    }
    expect(cues.say).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: 'Learned your sad, scared, angry, surprised face. Saved on this phone.',
      }),
    );
    const saved = useSettings.getState().taughtFace!;
    expect(Object.keys(saved.looks)).toEqual(['sad', 'scared', 'angry', 'surprised']);
    pose(21, 22, 46);
    watch(6);
    expect(result.current.observation.movement).toBe('scared');

    act(() => result.current.teach());
    act(() => result.current.teach());
    expect(result.current.teaching).toBeNull();
    expect(useSettings.getState().taughtFace).toBe(saved);

    rerender({ facing: 'back' });
    act(() => {
      jest.advanceTimersByTime(0);
    });
    show();
    expect(result.current.canTeach).toBe(false);
    watch(4);
    // Someone else gets only the shared limits, which call this wide eyes.
    expect(result.current.observation.movement).toBe('wide');
    unmount();
    jest.mocked(loadExpressionModels).mockImplementation(() => mockNeverLoads());
  });
  it('says once that dark glasses are worn, then never calls the hidden eyes closed or a look sad', async () => {
    const xyz = new Float32Array(1434);
    xyz.set([96, 100], 468 * 3);
    xyz.set([160, 100], 473 * 3);
    const scores = new Float32Array(52);
    jest.mocked(loadExpressionModels).mockResolvedValueOnce({
      mesh: { runSync: () => [xyz.buffer, new Float32Array([10]).buffer] },
      blends: { runSync: () => [scores.buffer] },
      looks: { runSync: () => [new Float32Array([0, 0, 0, 0, 0.9, 0, 0.1]).buffer] },
      emotions: { runSync: () => [new Float32Array([0, 0, 0, 0, 0, 0, 9, 0]).buffer] },
    } as unknown as ExpressionModels);
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'front', { width: 100, height: 100 }),
    );
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    const subject = {
      bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
      trackingId: 1,
      yawAngle: 0,
      pitchAngle: 0,
      rollAngle: 0,
      smilingProbability: 0.1,
      leftEyeOpenProbability: 0.05,
      rightEyeOpenProbability: 0.05,
      landmarks: {
        LEFT_EYE: { x: 0.625, y: 0.39 },
        RIGHT_EYE: { x: 0.375, y: 0.39 },
        NOSE_BASE: { x: 0.5, y: 0.5 },
      },
    };
    const detector = jest.mocked(createFaceDetector).mock.results.at(-1)!.value;
    detector.detectFaces.mockReturnValue([subject]);
    // Light skin with a black bar across both eyes.
    const pixels = new Uint8Array(65536).fill(180);
    pixels.fill(10, 80 * 256, 126 * 256);
    const tick = (times: number) => {
      for (let i = 0; i < times; i++)
        act(() => {
          jest.advanceTimersByTime(200);
          process({
            width: 256,
            height: 256,
            isPlanar: true,
            pixelFormat: 'yuv-420-8-bit-full',
            convertCameraPointToFramePoint: ({ x, y }: { x: number; y: number }) => ({
              x: x * 256,
              y: y * 256,
            }),
            getPlanes: () => [
              { width: 256, height: 256, bytesPerRow: 256, getPixelBuffer: () => pixels.buffer },
            ],
          } as unknown as Partial<Frame>);
        });
    };
    const said = (id: string) =>
      jest.mocked(cues.say).mock.calls.filter(([cue]) => cue.id === id).length;
    tick(12);
    expect(result.current.observation).toMatchObject({ darkGlasses: true, eyesClosed: undefined });
    expect(result.current.observation.movement).toBeUndefined();
    expect(said('feedback.darkGlasses')).toBe(1);
    expect(said('feedback.eyesClosed')).toBe(0);
    scores[44] = scores[45] = 0.8;
    tick(5);
    expect(result.current.observation.movement).toBe('smile');
    // Turning away asks for the face, not the eyes.
    detector.detectFaces.mockReturnValue([{ ...subject, yawAngle: 40 }]);
    tick(20);
    expect(cues.say).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'feedback.lookAtCamera', text: strings.feedback.turnFace }),
    );
    // Glasses off, so eyes count again.
    detector.detectFaces.mockReturnValue([subject]);
    pixels.fill(180);
    tick(5);
    expect(result.current.observation).toMatchObject({ darkGlasses: false, eyesClosed: true });
    unmount();
  });
  it('keeps describing the main face, turned 20 degrees, with someone behind it', async () => {
    const xyz = new Float32Array(1434);
    xyz.set([96, 100], 468 * 3);
    xyz.set([160, 100], 473 * 3);
    jest.mocked(loadExpressionModels).mockResolvedValueOnce({
      mesh: { runSync: () => [xyz.buffer, new Float32Array([10]).buffer] },
      blends: { runSync: () => [new Float32Array(52).buffer] },
      looks: { runSync: () => [new Float32Array([0, 0, 0, 0, 0.9, 0, 0.1]).buffer] },
      emotions: { runSync: () => [new Float32Array([0, 0, 0, 0, 0, 0, 9, 0]).buffer] },
    } as unknown as ExpressionModels);
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'back', { width: 100, height: 100 }),
    );
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    const angles = { yawAngle: 20, pitchAngle: -20, rollAngle: 0, smilingProbability: 0.1 };
    const landmarks = {
      LEFT_EYE: { x: 0.625, y: 0.39 },
      RIGHT_EYE: { x: 0.375, y: 0.39 },
      NOSE_BASE: { x: 0.5, y: 0.5 },
    };
    jest
      .mocked(createFaceDetector)
      .mock.results.at(-1)!
      .value.detectFaces.mockReturnValue([
        {
          bounds: { x: 0.8, y: 0.1, width: 0.1, height: 0.1 },
          trackingId: 2,
          ...angles,
          landmarks,
        },
        {
          bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
          trackingId: 1,
          ...angles,
          landmarks,
        },
      ]);
    for (let i = 0; i < 5; i++)
      act(() => {
        jest.advanceTimersByTime(200);
        process({
          width: 256,
          height: 256,
          isPlanar: true,
          pixelFormat: 'yuv-420-8-bit-full',
          convertCameraPointToFramePoint: ({ x, y }: { x: number; y: number }) => ({
            x: x * 256,
            y: y * 256,
          }),
          getPlanes: () => [
            {
              width: 256,
              height: 256,
              bytesPerRow: 256,
              getPixelBuffer: () => new Uint8Array(65536).buffer,
            },
          ],
        } as unknown as Partial<Frame>);
      });
    expect(result.current.observation.movement).toBe('sad');
    unmount();
  });
  it('requests native eye landmarks/classification, waits for persistent head turning and respects the master toggle', () => {
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'front', { width: 100, height: 100 }),
    );
    expect(jest.mocked(createFaceDetector).mock.calls.at(-1)![0]).toMatchObject({
      runLandmarks: true,
      runClassifications: true,
    });
    const detector = jest.mocked(createFaceDetector).mock.results.at(-1)!.value;
    detector.detectFaces.mockReturnValue([
      {
        bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
        trackingId: 1,
        yawAngle: 30,
        pitchAngle: 0,
        rollAngle: 0,
        smilingProbability: 0.8,
        landmarks: { LEFT_EYE: { x: 0.3, y: 0.4 }, RIGHT_EYE: { x: 0.6, y: 0.4 } },
      },
    ]);
    act(() => {
      process();
    });
    expect(result.current.observation.eyeContact).toBe(false);
    expect(cues.say).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: 'feedback.lookAtCamera' }),
    );
    act(() => {
      for (let i = 0; i < 15; i++) {
        jest.advanceTimersByTime(200);
        process();
      }
    });
    expect(cues.say).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'feedback.lookAtCamera', category: 'feedback' }),
    );
    const calls = detector.detectFaces.mock.calls.length;
    act(() => useSettings.getState().update({ liveFeedback: false }));
    act(() => {
      jest.advanceTimersByTime(200);
      expect(process().dispose).toHaveBeenCalledTimes(1);
    });
    expect(detector.detectFaces).toHaveBeenCalledTimes(calls);
    unmount();
  });
  it('runs same-frame pose inference and gives sustained head and posture issues independent turns', async () => {
    useSettings.getState().setFeedback('posture', true);
    const points = new Float32Array(51);
    for (let i = 0; i < 17; i++) points.set([0.5, 0.5, 1], i * 3);
    points.set([0.29, 0.5, 1], 0);
    points.set([0.2, 0.4, 1], 9);
    points.set([0.2, 0.6, 1], 12);
    points.set([0.3, 0.3, 1], 15);
    points.set([0.3, 0.7, 1], 18);
    points.set([0.8, 0.4, 1], 33);
    points.set([0.8, 0.6, 1], 36);
    const resized = {
      getPixelBuffer: () => new Uint8Array(192 * 192 * 3).buffer,
      dispose: jest.fn(),
    };
    const resources = {
      model: { runSync: jest.fn(() => [points.buffer]), dispose: jest.fn() },
      resizer: { resize: jest.fn(() => resized), dispose: jest.fn() },
    };
    jest
      .mocked(loadPoseResources)
      .mockResolvedValueOnce(resources as unknown as Awaited<ReturnType<typeof loadPoseResources>>);
    jest.mocked(loadExpressionModels).mockRejectedValueOnce(new Error('unavailable'));
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'front', { width: 100, height: 100 }),
    );
    // Posture loads after the expression models, never together with them.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
      await jest.advanceTimersByTimeAsync(10);
    });
    const detector = jest.mocked(createFaceDetector).mock.results.at(-1)!.value;
    detector.detectFaces.mockReturnValue([
      {
        bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
        trackingId: 1,
        yawAngle: 30,
        pitchAngle: 0,
        rollAngle: 0,
        smilingProbability: 0.8,
        landmarks: { LEFT_EYE: {}, RIGHT_EYE: {} },
      },
    ]);
    const metadata = {
      width: 192,
      height: 192,
      orientation: 'up' as const,
      isMirrored: false,
      convertFramePointToCameraPoint: (p: { x: number; y: number }) => ({
        x: p.x / 192,
        y: p.y / 192,
      }),
    };
    act(() => {
      for (let i = 0; i < 18; i++) {
        process(metadata);
        jest.advanceTimersByTime(200);
      }
    });
    expect(result.current.observation.posture).toBe('slouching');
    expect(cues.say).toHaveBeenCalledWith(expect.objectContaining({ id: 'feedback.lookAtCamera' }));
    expect(cues.say).toHaveBeenCalledWith(expect.objectContaining({ id: 'feedback.sitUp' }));
    expect(resized.dispose).toHaveBeenCalledTimes(18);
    unmount();
  });
  it('ignores disabled eye and expression measurements', () => {
    useSettings.getState().setFeedback('eyeContact', false);
    useSettings.getState().setFeedback('expression', false);
    const { result, unmount } = renderHook(() =>
      useFeedbackCamera(camera, true, 'back', { width: 100, height: 100 }),
    );
    act(() => process());
    expect(result.current.observation).toEqual({
      eyeContact: null,
      smiling: null,
      posture: 'unknown',
    });
    unmount();
  });
});
