import { useState } from 'react';
import { Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { cues } from '@/cues';
import { AccessibleButton, InfoCard, Screen, ScreenHeader } from '@/components';
import { nextOnboarding } from '@/features/onboarding/navigation';
import { HomeButton } from '@/features/onboarding/HomeButton';
import { useNarration } from '@/features/onboarding/useNarration';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

export default function Tutorial() {
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const go = (index: number) => {
    setAttempt(0);
    setStep(index);
  };
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const t = strings.onboarding,
    lesson = t.lessons[step];
  const { colors, typography, spacing } = useTheme();
  const progress = t.lesson(step + 1, t.lessons.length);
  const narration = useNarration(
    `tutorial.lesson.${step}`,
    `${progress}. ${lesson.title}. ${lesson.text} ${t.simulation} ${lesson.actions[0]}.`,
  );
  const tryExample = () => {
    narration.stop();
    const action = attempt % 2;
    setAttempt(action + 1);
    cues.say({
      id: 'tutorial.lesson.' + step,
      category: 'system',
      force: true,
      text: lesson.responses[action],
      earcon: step === 0 ? (action ? 'stop' : 'start') : step === 1 && action ? 'chime' : undefined,
      haptic: step === 1 && action ? 'single' : undefined,
    });
  };
  const practice = () => nextOnboarding('/permissions', replay === '1');
  return (
    <Screen key={step}>
      <ScreenHeader
        title={lesson.title}
        announce={false}
        onBack={() => (step ? go(step - 1) : router.back())}
      />
      <HomeButton />
      <Text style={[typography.label, { color: colors.textSecondary, marginBottom: spacing.md }]}>
        {progress}
      </Text>
      <Text style={[typography.body, { color: colors.textPrimary, marginBottom: spacing.xl }]}>
        {lesson.text}
      </Text>
      <InfoCard title={t.example} testID="tutorial-example">
        {attempt ? lesson.responses[attempt - 1] : t.simulation}
      </InfoCard>
      <AccessibleButton
        icon="hand-left-outline"
        label={lesson.actions[attempt % 2]}
        hint={t.simulation}
        onPress={tryExample}
        testID="tutorial-try"
      />
      <AccessibleButton
        icon="play-outline"
        label={t.again.label}
        hint={t.again.hint}
        onPress={narration.replay}
        testID="tutorial-repeat"
      />
      <AccessibleButton
        variant="primary"
        navigation
        label={step === t.lessons.length - 1 ? t.skipLessons.label : t.next.label}
        hint={t.next.hint}
        onPress={() => (step === t.lessons.length - 1 ? practice() : go(step + 1))}
        testID="tutorial-next"
      />
      {step < t.lessons.length - 1 ? (
        <AccessibleButton
          icon="settings-outline"
          label={t.skipLessons.label}
          hint={t.skipLessons.hint}
          onPress={practice}
          testID="tutorial-skip"
        />
      ) : null}
    </Screen>
  );
}
