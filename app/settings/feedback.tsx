import { Text } from 'react-native';
import { useTheme } from '@/theme';
import { router } from 'expo-router';

import { AccessibleButton, Screen, ScreenHeader, ToggleRow } from '@/components';
import { cues } from '@/cues';
import { strings } from '@/i18n';
import { useSettings } from '@/store/settingsStore';

export default function FeedbackSettings() {
  const t = strings.settings;
  const { colors, typography, spacing } = useTheme();
  const liveFeedback = useSettings((s) => s.liveFeedback);
  const taught = useSettings((s) => s.taughtFace !== null);
  const update = useSettings((s) => s.update);

  return (
    <Screen>
      <ScreenHeader title={t.groups.feedback.label} />
      <Text style={[typography.body, { color: colors.textPrimary, marginBottom: spacing.md }]}>
        {strings.feedback.voiceFallback}
      </Text>
      <ToggleRow
        icon="pulse-outline"
        label={t.liveFeedback.label}
        value={liveFeedback}
        onChange={(value) => update({ liveFeedback: value })}
        testID="setting-live-feedback"
      />
      <AccessibleButton
        navigation
        icon="options-outline"
        label={t.feedbackTypes.label}
        hint={t.feedbackTypes.hint}
        onPress={() => router.push('/settings/feedback-types')}
        testID="setting-feedback-types"
      />
      {taught ? (
        <AccessibleButton
          icon="trash-outline"
          {...strings.feedback.forget}
          onPress={() => {
            update({ taughtFace: null });
            cues.say({
              id: 'feedback.forgotten',
              category: 'system',
              text: strings.feedback.forgotten,
              force: true,
            });
          }}
          testID="setting-forget-face"
        />
      ) : null}
    </Screen>
  );
}
