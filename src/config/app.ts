import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const SUPPORT_EMAIL = 'projectvanguard.sg@gmail.com';

// Keep the 2.0 face-data disclosure available independently of main and temporary branches.
export const PRIVACY_POLICY_URL =
  'https://github.com/vanguard-com/app/blob/77a0c1434829e76a53dc6975d0861c054684a9a4/docs/PRIVACY.md';

export const APP_VERSION =
  (Platform.OS === 'ios' ? Constants.expoConfig?.ios?.version : undefined) ??
  Constants.expoConfig?.version ??
  '0.0.0';

/** Taps on the version number needed to toggle the hidden debug overlay. */
export const DEBUG_UNLOCK_TAPS = 5;
