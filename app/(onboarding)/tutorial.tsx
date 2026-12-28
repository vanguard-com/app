import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { cues } from '@/cues';
import { GUIDE_TONES, type GuideDirection } from '@/cues/guideTones';
import type { Earcon } from '@/cues/types';
import { AccessibleButton, Icon, Screen, ScreenHeader, type IconName } from '@/components';
import { Eclipse } from '@/components/Sapphire';
import { finishOnboarding } from '@/features/onboarding/navigation';
import { HomeButton } from '@/features/onboarding/HomeButton';
import { useNarration } from '@/features/onboarding/useNarration';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

const ICONS: readonly IconName[] = [
  'videocam-outline',
  'scan-outline',
  'sunny-outline',
  'pulse-outline',
  'image-outline',
];
/** The real sound for each line of a lesson's example, in the same order as its text. */
const SOUNDS: readonly (readonly { tone?: GuideDirection; earcon?: Earcon }[])[] = [
  [{ earcon: 'start' }, { earcon: 'stop' }],
  [{ tone: 'left' }, { tone: 'right' }, { tone: 'up' }, { tone: 'down' }, { earcon: 'chime' }],
];

export default function Tutorial() {
  const [step, setStep] = useState(0);
  const [played, setPlayed] = useState(false);
  const example = useRef({ run: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const stopExample = useCallback(() => {
    example.current.run++;
    clearTimeout(example.current.timer);
    cues.clearIds(['tutorial.example']);
  }, []);
  useEffect(() => stopExample, [stopExample]);
  useFocusEffect(useCallback(() => stopExample, [stopExample]));
  const go = (index: number) => {
    stopExample();
    setPlayed(false);
    setStep(index);
  };
  const t = strings.onboarding,
    lesson = t.lessons[step],
    last = step === t.lessons.length - 1;
  const { colors, typography, spacing, scheme } = useTheme();
  // The picture is decoration, so it gives way first on a short screen or with large text.
  const { height, fontScale } = useWindowDimensions();
  const art = Math.min(188, height / fontScale - 640);
  const progress = t.lesson(step + 1, t.lessons.length);
  const narration = useNarration(
    `tutorial.lesson.${step}`,
    `${progress}. ${lesson.title}. ${lesson.text}`,
  );
  // Say what each sound means, then play that sound.
  const hearExample = () => {
    narration.stop();
    stopExample();
    setPlayed(true);
    const run = example.current.run;
    const later = (action: () => void, ms: number) => {
      example.current.timer = setTimeout(() => {
        if (example.current.run === run) action();
      }, ms);
    };
    const play = (index: number) => {
      if (index >= lesson.example.length) return;
      const sound = SOUNDS[step]?.[index];
      const next = () => play(index + 1);
      cues.say({
        id: 'tutorial.example',
        category: 'system',
        force: true,
        text: lesson.example[index],
        earcon: sound?.earcon,
        onFinished: () => {
          const tone = sound?.tone;
          if (!tone) later(next, 400);
          else
            later(() => {
              cues.guideTone(GUIDE_TONES[tone]);
              later(next, 1000);
            }, 150);
        },
      });
    };
    play(0);
  };
  return (
    <Screen
      key={step}
      footer={
        last ? (
          <AccessibleButton
            variant="primary"
            icon="camera-outline"
            label={t.finish.label}
            hint={t.finish.hint}
            onPress={() => {
              narration.stop();
              stopExample();
              finishOnboarding();
            }}
            testID="tutorial-camera"
          />
        ) : (
          <AccessibleButton
            variant="primary"
            label={t.nextStep}
            hint={t.next.hint}
            onPress={() => go(step + 1)}
            testID="tutorial-next"
          />
        )
      }
    >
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
        {art < 90 ? null : scheme === 'dark' ? (
          <View style={{ width: art, height: art, alignItems: 'center', justifyContent: 'center' }}>
            <Eclipse />
            <Icon name={ICONS[step]} size={art / 3} color={colors.textPrimary} />
          </View>
        ) : (
          <View
            style={{
              padding: art / 6,
              borderRadius: 110,
              backgroundColor: colors.surface,
              borderColor: colors.divider,
              borderWidth: 1,
            }}
          >
            <Icon name={ICONS[step]} size={art / 2.4} color={colors.accent} />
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
          { textAlign: 'center', color: colors.accent, marginVertical: spacing.md },
        ]}
      >
        {played ? lesson.example.join(' ') : ''}
      </Text>
      <AccessibleButton
        icon="volume-high-outline"
        label={t.hearExample.label}
        hint={t.hearExample.hint}
        onPress={hearExample}
        testID="tutorial-try"
      />
      <AccessibleButton
        icon="play-outline"
        label={t.again.label}
        hint={t.again.hint}
        onPress={() => {
          stopExample();
          narration.replay();
        }}
        testID="tutorial-repeat"
      />
    </Screen>
  );
}
