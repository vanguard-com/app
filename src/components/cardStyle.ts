import type { ViewStyle } from 'react-native';

import { sapphire, type Theme } from '@/theme';

/**
 * Glass surface shared by buttons, rows and info panels. The visible 3:1 border keeps the edge
 * clear to low vision users, also on old phones that cannot draw the light inside it.
 */
export function cardStyle({ colors, layout, scheme }: Theme): ViewStyle {
  const dark = scheme === 'dark';
  return {
    backgroundColor: dark ? sapphire.glassBody : colors.surface,
    boxShadow: dark ? sapphire.glassLight : sapphire.lightGlass,
    borderColor: dark ? sapphire.glassEdge : colors.secondaryButton.border,
    borderWidth: layout.buttonBorderWidth,
    borderRadius: layout.cornerRadius,
  };
}

/** Blue glass for the main action. */
export function tintStyle({ scheme }: Theme): ViewStyle {
  return {
    // On white pages the blue stays solid, so white text keeps its contrast.
    backgroundColor: scheme === 'dark' ? sapphire.tintGlass : sapphire.tint,
    boxShadow: sapphire.tintLight,
    borderColor: sapphire.tintEdge,
  };
}
