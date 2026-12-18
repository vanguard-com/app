import { Text } from 'react-native';
import { router } from 'expo-router';

import { AccessibleButton, InfoCard, Screen, ScreenHeader } from '@/components';
import { useNarration } from '@/features/onboarding/useNarration';
import { describeShot } from '@/features/framing/composition';
import { subjectLabel } from '@/features/framing/subject';
import { strings } from '@/i18n';
import { useSession, type SubjectTarget } from '@/store/sessionStore';
import { useTheme } from '@/theme';
import { cues } from '@/cues';

// Phase 2 is face-first. Never offer a target the detector cannot track.
const OPTIONS: SubjectTarget[] = [{ kind: 'face' }];

export default function SubjectScreen() {
  const { colors, typography, spacing } = useTheme();
  const subject = useSession((s) => s.subject);
  const setSubject = useSession((s) => s.setSubject);
  const t = strings.subject;
  const plan = describeShot(useSession((s) => s.composition));
  const narration = useNarration(
    'subject.help',
    [
      t.screenAnnouncement,
      subjectLabel(subject) + '.',
      t.faceOnly,
      strings.shot.title + '. ' + plan + '.',
      t.guidanceHelp,
      strings.camera.settings.label + '.',
    ].join(' '),
  );

  const choose = (target: SubjectTarget) => {
    setSubject(target);
    cues.say({
      id: 'sys.subject.selected',
      category: 'system',
      text: t.selected(subjectLabel(target)),
      force: true,
    });
    router.back();
  };

  return (
    <Screen>
      <ScreenHeader title={t.title} announce={false} />
      <Text style={[typography.heading, { color: colors.textPrimary, marginBottom: spacing.lg }]}>
        {t.prompt}
      </Text>
      {OPTIONS.map((option) => (
        <AccessibleButton
          key={option.kind}
          icon="person-outline"
          label={subjectLabel(option)}
          hint={t.pick.hint}
          selected={subject.kind === option.kind}
          onPress={() => choose(option)}
          style={{ marginBottom: spacing.md }}
          testID={`subject-${option.kind}`}
        />
      ))}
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
