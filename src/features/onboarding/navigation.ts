import { VisionCamera } from 'react-native-vision-camera';
import { router, type Href } from 'expo-router';
import { useSettings } from '@/store/settingsStore';

export function nextOnboarding(
  pathname: '/tutorial' | '/practice' | '/permissions',
  replay: boolean,
) {
  router.push({ pathname, params: replay ? { replay: '1' } : {} } as Href);
}

export function finishOnboarding(replay: boolean) {
  if (replay) {
    if (router.canGoBack()) router.dismissTo('/settings/more');
    else router.replace('/settings/more');
  } else if (VisionCamera.cameraPermissionStatus !== 'authorized') {
    // Practice works without access. Only the live camera requires it.
    router.replace({ pathname: '/permissions', params: { quick: '1' } });
  } else {
    useSettings.getState().update({ onboardingComplete: true });
    router.replace('/camera');
  }
}
