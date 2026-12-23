import { AppState, Platform } from 'react-native';
import { AudioManager } from 'react-native-audio-api';

import { privateAndroidRoute, onHeadsetDisconnected } from '../../modules/lumi-audio-analysis';
import { hasEarphones } from './policy';

// Poll for manual output changes as well as listening for unplug events.
const POLL_MS = 4000;

let refresh: (() => void) | undefined;
export function refreshEarphones() {
  refresh?.();
}

async function privateAudioRoute() {
  if (Platform.OS === 'android') return privateAndroidRoute();
  return hasEarphones(await AudioManager.getDevicesInfo(), 'ios');
}

/** Calls `onChange` with true / false whenever earphones are connected or removed. */
export function watchEarphones(onChange: (connected: boolean) => void): () => void {
  let last: boolean | null = null;
  let stopped = false;
  let active = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

  let request = 0;
  const publish = (connected: boolean) => {
    if (stopped || connected === last) return;
    last = connected;
    onChange(connected);
  };
  const check = async () => {
    if (!active || stopped) return;
    const id = ++request;
    try {
      const privateOutput = await privateAudioRoute();
      if (id === request) publish(privateOutput);
    } catch {
      if (id === request) publish(false);
    }
  };

  refresh = () => {
    publish(false);
    void check();
  };
  check();
  const subscription = AudioManager.addSystemEventListener('routeChange', () => {
    // Stop a cue before waiting for the new route.
    publish(false);
    check();
  });
  const disconnect =
    Platform.OS === 'android'
      ? onHeadsetDisconnected(() => {
          ++request;
          publish(false);
        })
      : undefined;
  const foreground = AppState.addEventListener('change', (state) => {
    active = state === 'active';
    if (active) void check();
    else {
      ++request;
      publish(false);
    }
  });
  const timer = setInterval(() => {
    void check();
  }, POLL_MS);
  return () => {
    stopped = true;
    refresh = undefined;
    subscription?.remove();
    disconnect?.remove();
    foreground.remove();
    clearInterval(timer);
  };
}
