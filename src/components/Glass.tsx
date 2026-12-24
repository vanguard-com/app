import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { StyleSheet, View } from 'react-native';

import { sapphire } from '@/theme';

/** Apple's own glass, on iOS 26 and later. Some iOS 26 betas lack the API and would crash. */
const liquid = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * Glass behind controls. Place it first inside a rounded parent. `camera` carries a dark tint that
 * keeps white text at 7:1 over a white picture. `page` is clearer, for our own dark screens.
 * Callers draw a solid background instead when the phone asks for more contrast.
 */
export function Glass({ radius, tone = 'camera' }: { radius: number; tone?: 'camera' | 'page' }) {
  const fill = [StyleSheet.absoluteFill, { borderRadius: radius }];
  const camera = tone === 'camera';
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="glass"
    >
      {liquid ? <GlassView style={fill} glassEffectStyle="regular" colorScheme="dark" /> : null}
      <View
        style={[
          fill,
          {
            backgroundColor: camera ? sapphire.cameraGlass : sapphire.glassBody,
            boxShadow: camera ? sapphire.cameraLight : sapphire.glassLight,
          },
        ]}
      />
    </View>
  );
}
