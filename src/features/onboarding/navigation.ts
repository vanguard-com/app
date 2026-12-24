import { VisionCamera } from 'react-native-vision-camera';
import { router } from 'expo-router';
import { useSettings } from '@/store/settingsStore';

/** Open the camera, or the approvals page first when camera access is missing. */
export function finishOnboarding() {
  if (VisionCamera.cameraPermissionStatus !== 'authorized') {
    router.replace('/permissions');
  } else {
    useSettings.getState().update({ onboardingComplete: true });
    router.replace('/camera');
  }
}
