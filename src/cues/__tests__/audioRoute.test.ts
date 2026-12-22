import { AppState, Platform } from 'react-native';
import { onHeadsetDisconnected, privateAndroidRoute } from '../../../modules/lumi-audio-analysis';
import { AudioManager } from 'react-native-audio-api';
import { watchEarphones } from '../audioRoute';

it('drops the old route immediately and ignores stale detection after a failed refresh', async () => {
  jest.useFakeTimers();
  AppState.currentState = 'active';
  const getDevices = jest.mocked(AudioManager.getDevicesInfo);
  type Devices = Awaited<ReturnType<typeof AudioManager.getDevicesInfo>>;
  const headset = {
    currentOutputs: [{ category: 'Headphones' }],
    availableOutputs: [{ category: 'Wired Headset' }],
  } as unknown as Devices;
  let resolve!: (value: Devices) => void;
  getDevices
    .mockResolvedValueOnce(headset)
    .mockReturnValueOnce(
      new Promise<Devices>((done) => {
        resolve = done;
      }),
    )
    .mockRejectedValueOnce(new Error('No route'));
  const changed = jest.fn();
  const stop = watchEarphones(changed);
  try {
    await jest.advanceTimersByTimeAsync(0);
    expect(changed).toHaveBeenLastCalledWith(true);
    await jest.advanceTimersByTimeAsync(4000);
    const routeChange = jest
      .mocked(AudioManager.addSystemEventListener)
      .mock.calls.at(-1)![1] as () => void;
    routeChange();
    expect(changed).toHaveBeenLastCalledWith(false);
    resolve(headset);
    await jest.advanceTimersByTimeAsync(0);
    expect(changed.mock.calls).toEqual([[true], [false]]);
  } finally {
    stop();
    jest.useRealTimers();
  }
});

jest.mock('../../../modules/lumi-audio-analysis', () => ({
  privateAndroidRoute: jest.fn(),
  onHeadsetDisconnected: jest.fn(),
}));
it('drops a stale Android headset route immediately when unplugged during a pending check', async () => {
  jest.useFakeTimers();
  const platform = Platform.OS;
  Platform.OS = 'android';
  AppState.currentState = 'active';
  const changed = jest.fn(),
    remove = jest.fn();
  let finish!: (value: boolean) => void;
  jest
    .mocked(privateAndroidRoute)
    .mockResolvedValueOnce(true)
    .mockReturnValueOnce(
      new Promise((done) => {
        finish = done;
      }),
    );
  jest.mocked(onHeadsetDisconnected).mockReturnValue({ remove });
  const stop = watchEarphones(changed);
  try {
    await jest.advanceTimersByTimeAsync(4000);
    expect(changed).toHaveBeenLastCalledWith(true);
    jest.mocked(onHeadsetDisconnected).mock.calls.at(-1)![0]();
    expect(changed).toHaveBeenLastCalledWith(false);
    finish(true);
    await jest.advanceTimersByTimeAsync(0);
    expect(changed.mock.calls).toEqual([[true], [false]]);
  } finally {
    stop();
    Platform.OS = platform;
    jest.useRealTimers();
  }
  expect(remove).toHaveBeenCalledTimes(1);
});
