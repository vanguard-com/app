import { Platform } from 'react-native';
import { AudioManager } from 'react-native-audio-api';

import { hasEarphones } from './policy';

// Android does not report route changes to this library, so also check every few seconds.
const POLL_MS = 4000;

/** Calls `onChange` with true / false whenever earphones are connected or removed. */
export function watchEarphones(onChange: (connected: boolean) => void): () => void {
  let last: boolean | null = null;
  let stopped = false;
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';

  let request = 0;
  const publish = (connected: boolean) => {
    if (stopped || connected === last) return;
    last = connected;
    onChange(connected);
  };
  const check = async () => {
    const id = ++request;
    try {
      const info = await AudioManager.getDevicesInfo();
      if (id === request) publish(hasEarphones(info, platform));
    } catch {
      if (id === request) publish(false);
    }
  };

  check();
  const subscription = AudioManager.addSystemEventListener('routeChange', () => {
    // Stop a cue before waiting for the new route.
    publish(false);
    check();
  });
  const timer = setInterval(check, POLL_MS);
  return () => {
    stopped = true;
    subscription?.remove();
    clearInterval(timer);
  };
}
