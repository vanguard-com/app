import { StyleSheet, Text, View, useWindowDimensions, type TextStyle } from 'react-native';
import { useRef, type ReactNode } from 'react';
import { router } from 'expo-router';

import { strings } from '@/i18n';
import { useTheme } from '@/theme';
import { useScreenAnnouncement } from '@/utils/accessibility';

import { AccessibleButton } from './AccessibleButton';

export interface ScreenHeaderProps {
  title: string;
  titleStyle?: TextStyle;
  action?: ReactNode;
  /** Hide the back button (e.g. first onboarding screen). */
  hideBack?: boolean;
  onBack?: () => void;
  /** Narrated tutorials/review/playback manage their own speech. */
  announce?: boolean;
}

/** Title plus a large back button in the top left corner. */
export function ScreenHeader({
  title,
  titleStyle,
  hideBack,
  onBack,
  announce = true,
  action,
}: ScreenHeaderProps) {
  const { colors, typography, spacing } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = !hideBack && (fontScale > 1.4 || width < 360);
  const heading = useRef<Text>(null);
  useScreenAnnouncement(title, announce, heading);

  const goBack = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/camera');
  };

  return (
    <View
      style={[
        styles.row,
        { minHeight: 72, marginBottom: spacing.md },
        stacked && { flexWrap: 'wrap', justifyContent: 'space-between' },
      ]}
    >
      {hideBack ? null : (
        <AccessibleButton
          label={strings.common.back.label}
          hint={strings.common.back.hint}
          variant="plain"
          icon="chevron-back"
          text=""
          onPress={goBack}
          style={{ marginBottom: 0 }}
          testID="header-back"
        />
      )}
      {stacked ? action : null}
      <Text
        ref={heading}
        accessible
        accessibilityRole="header"
        style={[
          typography.heading,
          titleStyle,
          stacked ? { width: '100%' } : styles.title,
          { color: colors.textPrimary, textAlign: 'center', paddingHorizontal: 4 },
        ]}
      >
        {title}
      </Text>
      {!stacked && (action ?? (!hideBack ? <View style={{ width: 72 }} /> : null))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, flexWrap: 'wrap' },
});
