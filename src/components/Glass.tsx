import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { StyleSheet, View } from 'react-native';

import { sapphire } from '@/theme';

/** Apple's own glass, on iOS 26 and later. Some iOS 26 betas lack the API and would crash. */
const liquid = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * Glass behind camera controls. Place it first inside a rounded parent. The dark tint keeps white
 * text at 7:1 over a white picture. Callers draw a solid background instead when the phone asks
 * for more contrast or less transparency.
 */
export function Glass({ radius }: { radius: number }) {
  const fill = [StyleSheet.absoluteFill, { borderRadius: radius }];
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
          liquid
            ? { backgroundColor: sapphire.glassTint }
            : {
                backgroundColor: sapphire.smoke,
                experimental_backgroundImage: sapphire.sheen,
              },
        ]}
      />
    </View>
  );
}
