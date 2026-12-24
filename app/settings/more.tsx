import { router } from 'expo-router';

import { AccessibleButton, Screen, ScreenHeader } from '@/components';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

export default function MoreSettings() {
  const { spacing } = useTheme();
  const t = strings.settings;

  return (
    <Screen>
      <ScreenHeader title={t.groups.more.label} />
      <AccessibleButton
        navigation
        icon="cube-outline"
        label={strings.background.models.label}
        hint={strings.background.models.hint}
        onPress={() => router.push('/settings/models')}
        style={{ marginBottom: spacing.md }}
      />
      <AccessibleButton
        navigation
        icon="school-outline"
        label={t.replayTutorial.label}
        hint={t.replayTutorial.hint}
        onPress={() => router.push({ pathname: '/tutorial', params: { replay: '1' } })}
        style={{ marginBottom: spacing.md }}
        testID="setting-replay-tutorial"
      />
      <AccessibleButton
        navigation
        icon="information-circle-outline"
        label={strings.background.information.label}
        hint={strings.background.information.hint}
        onPress={() => router.push('/settings/information')}
      />
    </Screen>
  );
}
