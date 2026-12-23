import { useState } from 'react';
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { VisionCamera } from 'react-native-vision-camera';
import { AccessibleButton, Screen, ScreenHeader } from '@/components';
import { cues } from '@/cues';
import { finishOnboarding, nextOnboarding } from '@/features/onboarding/navigation';
import { HomeButton } from '@/features/onboarding/HomeButton';
import { useNarration } from '@/features/onboarding/useNarration';
import { useSettings } from '@/store/settingsStore';
import { PermissionDetails } from '@/features/permissions/PermissionDetails';
import { PERMISSION_KINDS } from '@/features/permissions/permissions';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

export default function PermissionSetup() {
  const [busy, setBusy] = useState(false);
  const { replay, quick } = useLocalSearchParams<{ replay?: string; quick?: string }>();
  const { colors, typography, spacing } = useTheme();
  const t = strings.onboarding;
  const action = quick === '1' ? t.finish : t.practiceLink;
  const narration = useNarration('access.intro', t.accessIntro);
  return (
    <Screen>
      <ScreenHeader title={t.accessTitle} announce={false} action={<HomeButton compact />} />
      <Text style={[typography.body, { color: colors.textPrimary, marginBottom: spacing.lg }]}>
        {t.accessIntro}
      </Text>
      {PERMISSION_KINDS.map((kind) => (
        <PermissionDetails key={kind} kind={kind} inline blocked={busy} onBusy={setBusy} />
      ))}
      <AccessibleButton
        variant="primary"
        label={action.label}
        hint={action.hint}
        disabled={busy}
        onPress={() => {
          narration.stop();
          if (quick === '1' && VisionCamera.cameraPermissionStatus !== 'authorized') {
            cues.say({
              id: 'access.required',
              category: 'system',
              text: t.needCamera,
              force: true,
            });
            return;
          }
          useSettings.getState().update({ permissionsReviewed: true });
          if (quick === '1') finishOnboarding(false);
          else nextOnboarding('/practice', replay === '1');
        }}
        testID="permission-next"
      />
    </Screen>
  );
}
