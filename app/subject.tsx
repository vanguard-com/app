import { Text } from 'react-native';
import { router } from 'expo-router';

import { AccessibleButton, InfoCard, Screen, ScreenHeader } from '@/components';
import { useNarration } from '@/features/onboarding/useNarration';
import { describeShot } from '@/features/framing/composition';
import { strings } from '@/i18n';
import { useSession } from '@/store/sessionStore';
import { useTheme } from '@/theme';
export default function SubjectScreen() {
  const { colors, typography, spacing } = useTheme();
  const t = strings.subject;
  const plan = describeShot(useSession((s) => s.composition));
  const narration = useNarration(
    'subject.help',
    [
      t.screenAnnouncement,
      t.faceOnly,
      strings.shot.title + '. ' + plan + '.',
      t.guidanceHelp,
      strings.camera.settings.label + '.',
    ].join(' '),
  );

  return (
    <Screen>
      <ScreenHeader title={t.title} announce={false} />
      <AccessibleButton
        label={strings.shot.title}
        hint={strings.shot.hint}
        icon="scan-outline"
        navigation
        onPress={() => router.push('/composition')}
        testID="subject-composition"
      />
      <InfoCard title={plan} icon="information-circle-outline">
        {t.faceOnly}
      </InfoCard>
      <Text style={[typography.body, { color: colors.textPrimary, marginBottom: spacing.lg }]}>
        {t.guidanceHelp}
      </Text>
      <AccessibleButton
        icon="play-outline"
        label={strings.onboarding.again.label}
        hint={strings.onboarding.again.hint}
        onPress={narration.replay}
        testID="subject-repeat"
      />
      <AccessibleButton
        navigation
        icon="settings-outline"
        label={strings.camera.settings.label}
        hint={strings.camera.settings.hint}
        onPress={() => router.push('/settings')}
        testID="subject-settings"
      />
    </Screen>
  );
}
