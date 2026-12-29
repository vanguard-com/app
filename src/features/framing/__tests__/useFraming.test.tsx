import { act, renderHook } from '@testing-library/react-native';
import type { CameraRef } from 'react-native-vision-camera';
import { createFaceDetectorOutput, type Face } from 'react-native-vision-camera-face-detector';

import { cues } from '@/cues';
import { GUIDE_TONES } from '@/cues/guideTones';
import { useFraming } from '../useFraming';
import { useSettings } from '@/store/settingsStore';

jest.mock('@/cues', () => ({
  cues: {
    say: jest.fn(),
    clearCategory: jest.fn(),
    startVisit: jest.fn(),
    guideTone: jest.fn(() => false),
  },
}));

describe('preview-to-phone guidance integration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    jest.clearAllMocks();
    useSettings.getState().reset();
  });
  afterEach(() => jest.useRealTimers());

  it('processes every observation without redrawing React for identical guidance', () => {
    const camera = {
      current: {
        preview: {},
        convertCameraPointToViewPoint: (p: { x: number; y: number }) => p,
      } as unknown as CameraRef,
    };
    const observation = jest.fn();
    let renders = 0;
    const { result, unmount } = renderHook(() => {
      renders++;
      return useFraming(camera, 'front', true, { width: 1000, height: 1000 }, false, observation);
    });
    const options = jest.mocked(createFaceDetectorOutput).mock.calls.at(-1)![0];
    const initial = renders;
    for (let index = 0; index < 100; index++) {
      jest.setSystemTime(index * 83);
      act(() =>
        options.onFacesDetected([
          {
            bounds: { x: 350 + (index % 3), y: 250, width: 300, height: 400 },
            trackingId: 1,
          } as unknown as Face,
        ]),
      );
    }
    expect(observation).toHaveBeenCalledTimes(100);
    expect(result.current.result.state).toBe('good');
    expect(renders - initial).toBeLessThanOrEqual(4);
    unmount();
  });

  it('says a centred face is in frame within a second, on every visit to Framing', () => {
    const real = jest.requireActual<typeof import('@/cues/scheduler')>('@/cues/scheduler');
    const scheduler = new real.CueScheduler();
    const spoken: (string | undefined)[] = [];
    jest.mocked(cues.startVisit).mockImplementation((c) => scheduler.startVisit(c));
    jest.mocked(cues.clearCategory).mockImplementation((c) => scheduler.clear(c));
    jest.mocked(cues.say).mockImplementation((cue) => {
      const accepted = scheduler.enqueue(cue, Date.now());
      const next = scheduler.next(Date.now(), false);
      if (next) spoken.push(next.text);
      return accepted;
    });
    const camera = {
      current: {
        preview: {},
        convertCameraPointToViewPoint: (p: unknown) => p,
      } as unknown as CameraRef,
    };
    const size = { width: 1000, height: 1000 };
    const face = { bounds: { x: 350, y: 300, width: 300, height: 400 }, trackingId: 1 } as Face;
    const { result, rerender, unmount } = renderHook(
      ({ active }: { active: boolean }) => useFraming(camera, 'front', active, size, true),
      { initialProps: { active: true } },
    );
    const stay = (ms: number) => {
      for (let at = 0; at < ms; at += 100)
        act(() => {
          result.current.receiveFaces([face]);
          jest.advanceTimersByTime(100);
        });
    };
    stay(1000);
    expect(spoken).toEqual(['Face in frame.']);
    // It never nags while the face stays in place.
    stay(15000);
    expect(spoken).toEqual(['Face in frame.']);
    rerender({ active: false });
    act(() => jest.advanceTimersByTime(1000));
    rerender({ active: true });
    stay(1000);
    expect(spoken).toEqual(['Face in frame.', 'Face in frame.']);
    unmount();
    for (const mock of [cues.startVisit, cues.clearCategory, cues.say])
      jest.mocked(mock).mockReset();
  });

  it('waits for a sustained correction before starting default beeps and stops on loss', () => {
    const camera = {
      current: {
        preview: {},
        convertCameraPointToViewPoint: (p: unknown) => p,
      } as unknown as CameraRef,
    };
    const { result, unmount } = renderHook(() =>
      useFraming(camera, 'front', true, { width: 1000, height: 1000 }, true),
    );
    const face = { bounds: { x: 740, y: 300, width: 300, height: 400 }, trackingId: 1 } as Face;
    for (let i = 0; i < 42; i++)
      act(() => {
        result.current.receiveFaces([face]);
        jest.advanceTimersByTime(100);
      });
    expect(cues.guideTone).not.toHaveBeenCalled();
    act(() => {
      result.current.receiveFaces([face]);
      jest.advanceTimersByTime(200);
    });
    expect(cues.guideTone).toHaveBeenCalledWith(GUIDE_TONES.right);
    jest.mocked(cues.guideTone).mockClear();
    act(() => {
      result.current.receiveFaces([]);
      jest.advanceTimersByTime(1200);
    });
    expect(cues.guideTone).not.toHaveBeenCalled();
    expect(result.current.statusText).toBe('Face last seen on the right. Move phone right.');
    expect(cues.say).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: 'Face last seen on the right. Move phone right.' }),
    );
    unmount();
  });

  it.each(['front', 'back'] as const)(
    'uses the visible offset directly with auto mirroring: %s',
    (facing) => {
      useSettings.getState().update({ cueType: 'tone' });
      const camera = {
        current: {
          preview: {},
          convertCameraPointToViewPoint: (p: { x: number; y: number }) => p,
        } as unknown as CameraRef,
      };
      const { result, unmount } = renderHook(() =>
        useFraming(camera, facing, true, { width: 1000, height: 1000 }),
      );
      const options = jest.mocked(createFaceDetectorOutput).mock.calls.at(-1)![0];
      expect(options.mirrorMode).toBe('auto');
      const face = {
        bounds: { x: 750, y: 300, width: 300, height: 400 },
        trackingId: 1,
      } as unknown as Face;
      act(() => options.onFacesDetected([face]));
      act(() => jest.advanceTimersByTime(300));
      act(() => options.onFacesDetected([face]));
      expect(result.current.result.state).toBe('right');
      expect(result.current.statusText).toBe('Move phone right.');
      act(() => jest.advanceTimersByTime(100));
      expect(cues.guideTone).toHaveBeenLastCalledWith(GUIDE_TONES.right);
      act(() => useSettings.getState().update({ reverseSelfieCues: true }));
      act(() => options.onFacesDetected([face]));
      act(() => jest.advanceTimersByTime(300));
      act(() => options.onFacesDetected([face]));
      act(() => jest.advanceTimersByTime(100));
      expect(result.current.statusText).toBe(
        facing === 'front' ? 'Move phone left.' : 'Move phone right.',
      );
      expect(cues.guideTone).toHaveBeenLastCalledWith(
        facing === 'front' ? GUIDE_TONES.left : GUIDE_TONES.right,
      );
      unmount();
    },
  );

  it.each([
    ['front', 'Face not found. Hold the phone at eye level and slowly sweep sideways.'],
    ['back', 'No face in view. To film a person, slowly sweep the phone sideways.'],
  ] as const)('says which camera is on when it finds no face: %s', (facing, text) => {
    const camera = { current: { preview: {} } as unknown as CameraRef };
    const { result, unmount } = renderHook(() =>
      useFraming(camera, facing, true, { width: 1000, height: 1000 }, true),
    );
    act(() => {
      result.current.receiveFaces([]);
      jest.advanceTimersByTime(3000);
    });
    expect(result.current.statusText).toBe(text);
    // The back camera may be filming a place, so it mentions the missing face only once.
    expect(cues.say).toHaveBeenCalledWith(
      expect.objectContaining({ text, silentUntilChange: facing === 'back' }),
    );
    unmount();
  });

  it('keeps 1 steady message on the back camera when a face flickers at the edge', () => {
    const camera = {
      current: {
        preview: {},
        convertCameraPointToViewPoint: (p: unknown) => p,
      } as unknown as CameraRef,
    };
    const { result, unmount } = renderHook(() =>
      useFraming(camera, 'back', true, { width: 1000, height: 1000 }, true),
    );
    const edge = { bounds: { x: 800, y: 300, width: 250, height: 350 }, trackingId: 1 } as Face;
    const shown = new Set<string>();
    act(() => jest.advanceTimersByTime(1500));
    jest.mocked(cues.clearCategory).mockClear();
    for (let i = 0; i < 100; i++)
      act(() => {
        // 1 glimpse every 2 seconds.
        result.current.receiveFaces(i % 20 === 0 ? [edge] : []);
        jest.advanceTimersByTime(100);
        shown.add(result.current.statusText);
      });
    const text = 'No face in view. To film a person, slowly sweep the phone sideways.';
    expect([...shown]).toEqual([text]);
    expect(new Set(jest.mocked(cues.say).mock.calls.map(([cue]) => cue.text))).toEqual(
      new Set([text]),
    );
    // Nothing cut the sentence off.
    expect(cues.clearCategory).not.toHaveBeenCalled();
    unmount();
  });

  it('never says the face is missing while it can see one', () => {
    const camera = {
      current: {
        preview: {},
        convertCameraPointToViewPoint: (p: unknown) => p,
      } as unknown as CameraRef,
    };
    const { result, unmount } = renderHook(() =>
      useFraming(camera, 'front', true, { width: 1000, height: 1000 }),
    );
    const options = jest.mocked(createFaceDetectorOutput).mock.calls.at(-1)![0];
    const at = (x: number, y: number, trackingId = 1) =>
      ({ bounds: { x, y, width: 300, height: 400 }, trackingId }) as unknown as Face;
    const shown: string[] = [];
    const frames = (faces: Face[], count: number) => {
      for (let i = 0; i < count; i++)
        act(() => {
          options.onFacesDetected(faces);
          jest.advanceTimersByTime(80);
          if (shown.at(-1) !== result.current.statusText) shown.push(result.current.statusText);
        });
    };
    frames([at(750, 300)], 8); // Off to the right.
    frames([at(20, 300)], 8); // Crosses to the left.
    frames([], 3); // A few missed frames.
    frames([at(20, 300)], 8);
    frames([at(30, 300, 2)], 20); // The detector renames the same face.
    act(() => options.onError?.(new Error('one bad frame')));
    frames([at(350, 300, 2)], 8); // In frame.
    expect(shown).toEqual([
      'Looking for your face.',
      'Move phone right.',
      'Move phone left.',
      'Face in frame.',
    ]);
    const spoken = jest.mocked(cues.say).mock.calls.map(([cue]) => cue.text);
    expect(spoken.filter((text) => /not found|unavailable/i.test(text ?? ''))).toEqual([]);
    unmount();
  });

  it('moves the face outline without redrawing the camera screen', () => {
    const camera = {
      current: {
        preview: {},
        convertCameraPointToViewPoint: (p: unknown) => p,
      } as unknown as CameraRef,
    };
    let renders = 0;
    const { result, unmount } = renderHook(() => {
      renders++;
      return useFraming(camera, 'front', true, { width: 1000, height: 1000 }, true);
    });
    const see = (x: number) =>
      act(() => {
        result.current.receiveFaces([
          { bounds: { x, y: 300, width: 300, height: 400 }, trackingId: 1 } as Face,
        ]);
        jest.advanceTimersByTime(120);
      });
    for (let i = 0; i < 5; i++) see(350);
    const settled = renders;
    see(370);
    expect(result.current.boxes.getState().box?.x).toBeGreaterThan(0.35);
    expect(renders).toBe(settled);
    act(() => jest.advanceTimersByTime(1200));
    expect(result.current.boxes.getState().box).toBeNull();
    unmount();
  });
});
