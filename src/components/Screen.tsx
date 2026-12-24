import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { Ambient, Stars } from './Sapphire';
import { useTheme } from '@/theme';

/** Standard non-camera screen: safe area, themed background, scrolls when text is large. */
export function Screen({
  children,
  lighting = 'default',
  stars = false,
}: {
  children: ReactNode;
  lighting?: 'default' | 'off';
  /** Night sky for Home and first run. Keep it off pages with much to read. */
  stars?: boolean;
}) {
  const { colors, spacing, scheme } = useTheme();
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {scheme === 'dark' && lighting === 'default' ? <Ambient /> : null}
      {scheme === 'dark' && stars ? <Stars /> : null}
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{
          flexGrow: 1,
          width: '100%',
          maxWidth: 640,
          alignSelf: 'center',
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: spacing.xl,
        }}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
