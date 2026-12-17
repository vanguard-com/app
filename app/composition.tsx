import { useState } from 'react';
import { router } from 'expo-router';
import { AccessibleButton, AdjustableRow, InfoCard, Screen, ScreenHeader } from '@/components';
import { useSession } from '@/store/sessionStore';
import { nextInCycle } from '@/store/settingsStore';
import {
  describeShot,
  positions,
  sizes,
  positionNames,
  sizeNames,
} from '@/features/framing/composition';
import { useShotSpeech } from '@/features/framing/useShotSpeech';
import { useNarration } from '@/features/onboarding/useNarration';
import { cues } from '@/cues';

import { strings } from '@/i18n';
const t = strings.shot;
export default function CompositionScreen() {
  const current = useSession((s) => s.composition);
  const [draft, setDraft] = useState(current);
  const [automatic, setAutomatic] = useState(true);
  const narration = useNarration(
    'shot.help',
    `${t.title}. ${t.help} ${t.current}. ${describeShot(current)}.`,
    automatic,
  );
  const speech = useShotSpeech(setDraft);
  const adjust = (key: 'position' | 'size', direction: 1 | -1) => {
    setAutomatic(false);
    narration.stop();
    speech.clear();
    setDraft((previous) =>
      key === 'position'
        ? { ...previous, position: nextInCycle(positions, previous.position, direction) }
        : { ...previous, size: nextInCycle(sizes, previous.size, direction) },
    );
  };
  const apply = () => {
    useSession.getState().setComposition(draft);
    cues.say({
      id: 'shot.applied',
      category: 'system',
      text: `${strings.camera.modes.framing}. ${describeShot(draft)}.`,
      force: true,
    });
    router.dismissTo('/camera');
  };
  return (
    <Screen>
      <ScreenHeader title={t.title} announce={false} />
      <InfoCard>{t.help}</InfoCard>
      <AccessibleButton
        icon={speech.busy ? 'stop' : 'mic-outline'}
        label={speech.busy ? t.cancel : t.speak}
        hint={speech.busy ? t.cancelHint : t.speakHint}
        testID="shot-speak"
        onPress={() => {
          setAutomatic(false);
          narration.stop();
          if (speech.busy) speech.stop();
          else void speech.start();
        }}
      />
      {speech.message ? <InfoCard>{speech.message}</InfoCard> : null}
      {!speech.busy ? (
        <>
          <AdjustableRow
            label={t.position}
            valueText={positionNames[draft.position]}
            onIncrement={() => adjust('position', 1)}
            onDecrement={() => adjust('position', -1)}
            testID="shot-position"
          />
          <AdjustableRow
            label={t.distance}
            valueText={sizeNames[draft.size]}
            onIncrement={() => adjust('size', 1)}
            onDecrement={() => adjust('size', -1)}
            testID="shot-distance"
          />
          <AccessibleButton
            variant="primary"
            label={t.apply}
            hint={`${t.applyHint}. ${describeShot(draft)}.`}
            icon="checkmark-circle-outline"
            onPress={apply}
            testID="shot-apply"
          />
        </>
      ) : null}
    </Screen>
  );
}
