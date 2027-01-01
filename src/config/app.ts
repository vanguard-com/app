import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const SUPPORT_EMAIL = 'support@vanguard-ai.app';

export const PRIVACY_POLICY_URL = 'https://vanguard-ai.app/privacy/';

export const APP_VERSION =
  (Platform.OS === 'ios' ? Constants.expoConfig?.ios?.version : undefined) ??
  Constants.expoConfig?.version ??
  '0.0.0';

/** Taps on the version number needed to toggle the hidden debug overlay. */
export const DEBUG_UNLOCK_TAPS = 5;
