import { useState } from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { cues } from '@/cues';
import { AccessibleButton, Icon, Screen, ScreenHeader } from '@/components';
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
  const { width, height } = useWindowDimensions();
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
        title={t.tutorialTitle}
        action={<HomeButton compact />}
        announce={false}
        onBack={() => (step ? go(step - 1) : router.back())}
      />
      <View style={{ flexDirection: 'row', alignSelf: 'center', width: '78%', gap: 7 }}>
        {t.lessons.map((item, index) => (
          <View
            key={item.title}
            style={{
              height: 6,
              borderRadius: 3,
              flex: 1,
              backgroundColor: index <= step ? colors.accent : colors.divider,
            }}
          />
        ))}
      </View>
      <Text
        style={[
          typography.caption,
          { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm },
        ]}
      >
        {progress}
      </Text>
      <View style={{ alignItems: 'center', justifyContent: 'center', marginVertical: spacing.md }}>
        {step <= 1 ? (
          <Image
            accessible={false}
            resizeMode="contain"
            source={require('../../assets/midnight/headphones.png')}
            style={{ width: '100%', height: Math.min(260, (width - 48) * 0.66, height * 0.23) }}
          />
        ) : (
          <View
            style={{
              padding: spacing.xl,
              borderRadius: 110,
              backgroundColor: colors.surface,
              borderColor: colors.divider,
              borderWidth: 1,
            }}
          >
            <Icon
              name={step === 2 ? 'sunny-outline' : step === 3 ? 'pulse-outline' : 'image-outline'}
              size={80}
              color={colors.accent}
            />
          </View>
        )}
      </View>
      <Text
        accessibilityRole="header"
        style={[
          typography.title,
          { textAlign: 'center', color: colors.textPrimary, marginBottom: spacing.sm },
        ]}
      >
        {lesson.title}
      </Text>
      <Text style={[typography.body, { textAlign: 'center', color: colors.textPrimary }]}>
        {lesson.text}
      </Text>
      <Text
        testID="tutorial-example"
        style={[
          typography.label,
          {
            textAlign: 'center',
            color: attempt ? colors.accent : colors.textSecondary,
            marginVertical: spacing.md,
          },
        ]}
      >
        {attempt ? lesson.responses[attempt - 1] : t.simulation}
      </Text>
      <AccessibleButton
        variant="primary"
        icon="volume-high-outline"
        label={lesson.actions[attempt % 2]}
        hint={t.simulation}
        onPress={tryExample}
        testID="tutorial-try"
      />
      <AccessibleButton
        variant="plain"
        label={step === t.lessons.length - 1 ? t.skipLessons.label : t.nextStep}
        hint={t.next.hint}
        onPress={() => (step === t.lessons.length - 1 ? practice() : go(step + 1))}
        testID="tutorial-next"
      />
      <AccessibleButton
        icon="play-outline"
        label={t.again.label}
        hint={t.again.hint}
        onPress={narration.replay}
        testID="tutorial-repeat"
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
