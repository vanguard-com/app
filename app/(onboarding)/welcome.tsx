import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { APP_VERSION } from '@/config/app';
import { nextInCycle, useSettings, type Appearance } from '@/store/settingsStore';
import { AccessibleButton, Glass, Icon, Screen } from '@/components';
import { Eclipse, Viewfinder } from '@/components/Sapphire';
import { useSettingFeedback } from '@/components/useSettingFeedback';
import { finishOnboarding } from '@/features/onboarding/navigation';
import { useNarration } from '@/features/onboarding/useNarration';
import { strings } from '@/i18n';
import { darkPalette, sapphire, useSolidControls, useTheme } from '@/theme';

const choices: Appearance[] = ['dark', 'light', 'system'];
export default function Welcome() {
  const { colors, typography, spacing, scheme } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const t = strings.onboarding;
  const appearance = useSettings((s) => s.appearance);
  const update = useSettings((s) => s.update);
  const announce = useSettingFeedback(t.appearance.label, t.appearance[appearance]);
  const [focus, setFocus] = useState(false);
  const diameter = Math.min(width - 32, Math.max(224, height * 0.47), 480);
  const large = fontScale > 1.5;
  const solid = useSolidControls();
  const glass = scheme === 'dark' && !solid;
  useNarration('tutorial.welcome', t.title + '. ' + t.intro);
  return (
    <Screen stars>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <Icon name="moon" color={colors.accent} size={28} />
          <Text
            accessible
            accessibilityLabel={t.title}
            accessibilityHint={t.intro}
            accessibilityRole="header"
            style={[
              typography.title,
              { color: colors.textPrimary, marginLeft: spacing.sm, flexShrink: 1 },
            ]}
          >
            {strings.appName}
          </Text>
        </View>
        <AccessibleButton
          testID="welcome-appearance"
          label={t.appearance.label + ', ' + t.appearance[appearance]}
          hint={t.appearance.hint}
          variant="plain"
          icon={
            appearance === 'system'
              ? 'phone-portrait-outline'
              : scheme === 'dark'
                ? 'moon-outline'
                : 'sunny-outline'
          }
          text=""
          style={{ marginBottom: 0 }}
          onPress={() => {
            announce();
            update({ appearance: nextInCycle(choices, appearance) });
          }}
        />
      </View>
      <View
        style={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: spacing.md,
        }}
      >
        <Pressable
          testID="welcome-skip"
          accessible
          accessibilityRole="button"
          accessibilityLabel={t.skip.label}
          accessibilityHint={t.skip.hint}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onPress={() => {
            update({ permissionsReviewed: true });
            finishOnboarding();
          }}
          style={({ pressed }) => ({
            alignItems: 'center',
            justifyContent: 'center',
            width: diameter,
            minWidth: 72,
            minHeight: diameter,
            borderRadius: diameter / 2,
            borderWidth: 4,
            borderColor: pressed || focus ? colors.accent : 'transparent',
            backgroundColor: glass ? 'transparent' : darkPalette.background,
          })}
        >
          <Eclipse />
          <View style={{ alignItems: 'center', paddingVertical: 24, maxWidth: '90%' }}>
            <Icon
              name="camera-outline"
              color={darkPalette.textPrimary}
              size={Math.min(66, diameter * 0.21)}
            />
            <Text
              style={[
                large ? typography.heading : typography.title,
                {
                  color: darkPalette.textPrimary,
                  textAlign: 'center',
                  marginTop: 6,
                  backgroundColor: large ? darkPalette.background : 'transparent',
                },
              ]}
            >
              {t.skip.label}
            </Text>
            {!large ? <Viewfinder side={28} inset={-16} /> : null}
          </View>
        </Pressable>
      </View>
      <AccessibleButton
        icon="book-outline"
        {...t.start}
        onPress={() => router.push('/tutorial')}
        style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}
        testID="welcome-start"
      />
      <View
        style={{
          flexDirection: large ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'space-around',
          gap: spacing.sm,
          marginTop: spacing.md,
          paddingHorizontal: spacing.md,
          paddingVertical: 2,
          borderRadius: 40,
          borderWidth: 1,
          borderColor: glass ? sapphire.glassEdge : colors.divider,
          backgroundColor: glass ? 'transparent' : colors.surface,
        }}
      >
        {glass ? <Glass radius={40} tone="page" /> : null}
        <View
          accessible
          accessibilityLabel={t.home.label}
          accessibilityState={{ selected: true }}
          style={{ alignItems: 'center', flexShrink: 1, minWidth: 72 }}
        >
          <Icon name="home" size={28} color={colors.accent} />
          <Text style={[typography.label, { color: colors.textPrimary, marginTop: 4 }]}>
            {t.home.label}
          </Text>
        </View>
        <Text
          style={[typography.caption, { color: colors.textSecondary, flexShrink: 1 }]}
          testID="welcome-version"
        >
          {strings.appName + ' ' + APP_VERSION}
        </Text>
        <AccessibleButton
          stacked
          variant="plain"
          icon="settings-outline"
          {...strings.camera.settings}
          onPress={() => router.push('/settings')}
          style={{ marginBottom: 0, paddingHorizontal: 4, flexShrink: 1 }}
          testID="welcome-settings"
        />
      </View>
    </Screen>
  );
}
