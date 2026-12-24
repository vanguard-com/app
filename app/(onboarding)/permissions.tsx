import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { VisionCamera } from 'react-native-vision-camera';
import { AccessibleButton, Icon, Screen, ScreenHeader, type IconName } from '@/components';
import { cardStyle } from '@/components/cardStyle';
import { cues } from '@/cues';
import { finishOnboarding } from '@/features/onboarding/navigation';
import { HomeButton } from '@/features/onboarding/HomeButton';
import { useNarration } from '@/features/onboarding/useNarration';
import { useSettings } from '@/store/settingsStore';
import { PermissionDetails } from '@/features/permissions/PermissionDetails';
import { requestMissingPermissions } from '@/features/permissions/requestAll';
import { PERMISSION_KINDS, type PermissionKind } from '@/features/permissions/permissions';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

const ICONS: Record<PermissionKind, IconName> = {
  camera: 'videocam-outline',
  microphone: 'mic-outline',
  speech: 'chatbubble-outline',
  photos: 'images-outline',
};

export default function PermissionSetup() {
  const [busy, setBusy] = useState(false);
  const { first } = useLocalSearchParams<{ first?: string }>();
  const firstRun = first === '1';
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const theme = useTheme();
  const { colors, typography, spacing, layout } = theme;
  const t = strings.onboarding;
  const action = firstRun ? t.firstFinish : t.finish;
  const intro = firstRun ? t.firstIntro : t.accessIntro;
  const narration = useNarration('access.intro', intro);
  const finishFirstRun = async () => {
    if (job.current) return;
    const current = new AbortController();
    job.current = current;
    setBusy(true);
    await requestMissingPermissions(current.signal);
    if (current.signal.aborted) return;
    useSettings.getState().update({ permissionsReviewed: true });
    router.replace('/welcome');
  };
  return (
    <Screen stars={firstRun}>
      <ScreenHeader
        title={t.accessTitle}
        announce={false}
        hideBack={firstRun}
        action={firstRun ? undefined : <HomeButton compact />}
      />
      <Text style={[typography.body, { color: colors.textPrimary, marginBottom: spacing.lg }]}>
        {intro}
      </Text>
      {firstRun ? (
        // One button asks for everything, so the list is only for reading.
        <View
          style={[
            cardStyle(theme),
            {
              paddingHorizontal: spacing.md,
              marginBottom: spacing.lg,
              borderColor: colors.divider,
            },
          ]}
        >
          {PERMISSION_KINDS.map((kind, index) => (
            <View
              key={kind}
              accessible
              testID={'approval-' + kind}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.md,
                borderTopWidth: index ? 1 : 0,
                borderTopColor: colors.divider,
              }}
            >
              <Icon name={ICONS[kind]} color={colors.accent} size={layout.iconSize} />
              <View style={{ flex: 1 }}>
                <Text style={[typography.label, { color: colors.textPrimary }]}>
                  {strings.permissions.names[kind]}
                </Text>
                <Text style={[typography.body, { color: colors.textSecondary }]}>
                  {strings.permissions.reasons[kind]}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        PERMISSION_KINDS.map((kind) => (
          <PermissionDetails key={kind} kind={kind} inline blocked={busy} onBusy={setBusy} />
        ))
      )}
      <AccessibleButton
        variant="primary"
        label={action.label}
        hint={action.hint}
        disabled={busy}
        onPress={() => {
          narration.stop();
          if (firstRun) {
            void finishFirstRun();
            return;
          }
          if (VisionCamera.cameraPermissionStatus !== 'authorized') {
            cues.say({
              id: 'access.required',
              category: 'system',
              text: t.needCamera,
              force: true,
            });
            return;
          }
          useSettings.getState().update({ permissionsReviewed: true });
          finishOnboarding();
        }}
        testID="permission-next"
      />
    </Screen>
  );
}
