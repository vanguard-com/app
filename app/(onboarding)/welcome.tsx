import { APP_VERSION } from '@/config/app';
import { Text } from 'react-native';
import { useSettings } from '@/store/settingsStore';
import { AccessibleButton, Screen, ScreenHeader } from '@/components';
import { finishOnboarding, nextOnboarding } from '@/features/onboarding/navigation';
import { useNarration } from '@/features/onboarding/useNarration';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

export default function Welcome() {
  const { colors, typography, spacing } = useTheme();
  const t = strings.onboarding;
  useNarration('tutorial.welcome', `${t.title}. ${t.intro}`);
  const skip = t.skip;
  return (
    <Screen>
      <ScreenHeader title={t.title} hideBack announce={false} />
      <Text style={[typography.body, { color: colors.textPrimary, marginBottom: spacing.xl }]}>
        {t.intro}
      </Text>
      <AccessibleButton
        icon="school-outline"
        label={t.start.label}
        hint={t.start.hint}
        onPress={() => nextOnboarding('/tutorial', false)}
        testID="welcome-start"
      />
      <AccessibleButton
        variant="primary"
        icon="camera-outline"
        label={skip.label}
        hint={skip.hint}
        onPress={() => {
          useSettings.getState().update({ permissionsReviewed: true });
          finishOnboarding(false);
        }}
        testID="welcome-skip"
      />
      <Text
        style={[typography.body, { color: colors.textSecondary }]}
        testID="welcome-version"
      >{`Lumi ${APP_VERSION}`}</Text>
    </Screen>
  );
}
