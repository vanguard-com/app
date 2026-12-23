import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useSettings } from '@/store/settingsStore';
import { getTheme, type ColorScheme, type Theme } from './theme';

/**
 * Current theme. Home allows Midnight, Light or device colours unless `forceScheme` is passed
 * (the camera screen always passes 'dark').
 */
export function useTheme(forceScheme?: ColorScheme): Theme {
  const system = useColorScheme();
  const appearance = useSettings((s) => s.appearance);
  const scheme: ColorScheme =
    forceScheme ?? (appearance === 'system' ? (system === 'light' ? 'light' : 'dark') : appearance);
  return useMemo(() => getTheme(scheme), [scheme]);
}
