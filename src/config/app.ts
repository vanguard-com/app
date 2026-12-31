import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const SUPPORT_EMAIL = 'projectvanguard.sg@gmail.com';

// Keep the current face-data disclosure available independently of main and temporary branches.
export const PRIVACY_POLICY_URL =
  'https://github.com/vanguard-com/app/blob/e837c468c96936020759b07d007ec8a5e33a3275/docs/PRIVACY.md';

export const APP_VERSION =
  (Platform.OS === 'ios' ? Constants.expoConfig?.ios?.version : undefined) ??
  Constants.expoConfig?.version ??
  '0.0.0';

/** Taps on the version number needed to toggle the hidden debug overlay. */
export const DEBUG_UNLOCK_TAPS = 5;
