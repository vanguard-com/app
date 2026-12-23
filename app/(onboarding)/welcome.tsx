import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { VisionCamera } from 'react-native-vision-camera';
import { APP_VERSION } from '@/config/app';
import { nextInCycle, useSettings, type Appearance } from '@/store/settingsStore';
import { AccessibleButton, Icon, Screen } from '@/components';
import { Eclipse, Viewfinder } from '@/components/Sapphire';
import { useSettingFeedback } from '@/components/useSettingFeedback';
import { finishOnboarding, nextOnboarding } from '@/features/onboarding/navigation';
import { useNarration } from '@/features/onboarding/useNarration';
import { useAppActive } from '@/hooks/useAppActive';
import { strings } from '@/i18n';
import { darkPalette, useTheme } from '@/theme';

const choices: Appearance[] = ['dark', 'light', 'system'];
export default function Welcome() {
  const { colors, typography, spacing, scheme } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const t = strings.onboarding;
  const appearance = useSettings((s) => s.appearance);
  const update = useSettings((s) => s.update);
  const announce = useSettingFeedback(t.appearance.label, t.appearance[appearance]);
  // Both hooks redraw Home after the approvals page or phone settings change access.
  useIsFocused();
  useAppActive();
  const cameraAllowed = VisionCamera.cameraPermissionStatus === 'authorized';
  const [focus, setFocus] = useState(false);
  const diameter = Math.min(width - 32, Math.max(224, height * 0.47), 480);
  const large = fontScale > 1.5;
  // Two buttons share a row only while both labels fit on one line.
  const stack = fontScale > 1.15 || width < 360;
  useNarration('tutorial.welcome', t.title + '. ' + t.intro);
  return (
    <Screen>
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
                ? 'sunny-outline'
                : 'moon-outline'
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
          accessibilityLabel={
            cameraAllowed ? t.skip.label : `${t.skip.label}, ${t.needsApproval.toLowerCase()}`
          }
          accessibilityHint={t.skip.hint}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onPress={() => {
            update({ permissionsReviewed: true });
            finishOnboarding(false);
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
            backgroundColor: darkPalette.background,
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
            {!cameraAllowed ? (
              <Text
                style={[
                  typography.caption,
                  { color: darkPalette.textSecondary, textAlign: 'center', marginTop: 4 },
                ]}
              >
                {t.needsApproval}
              </Text>
            ) : null}
            {!large ? <Viewfinder side={28} inset={-16} /> : null}
          </View>
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: stack ? 'column' : 'row',
          gap: stack ? 0 : spacing.sm,
          width: '100%',
          maxWidth: 420,
          alignSelf: 'center',
        }}
      >
        <AccessibleButton
          icon="book-outline"
          {...t.start}
          style={stack ? undefined : { flex: 1 }}
          onPress={() => nextOnboarding('/tutorial', false)}
          testID="welcome-start"
        />
        <AccessibleButton
          icon="shield-checkmark-outline"
          {...t.approvals}
          style={stack ? undefined : { flex: 1 }}
          onPress={() => router.push({ pathname: '/permissions', params: { quick: '1' } })}
          testID="welcome-approvals"
        />
      </View>
      <View
        style={{
          flexDirection: large ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'space-around',
          gap: spacing.sm,
          marginTop: spacing.md,
        }}
      >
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
