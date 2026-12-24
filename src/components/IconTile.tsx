import { View } from 'react-native';

import { darkPalette, sapphire } from '@/theme';

import { Icon, type IconName } from './Icon';

/** White icon on a small raised blue tile, as in iPhone Settings. */
export function IconTile({ name }: { name: IconName }) {
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: sapphire.tint,
        boxShadow: sapphire.tileLight,
      }}
    >
      <Icon name={name} color={darkPalette.textPrimary} size={23} />
    </View>
  );
}
