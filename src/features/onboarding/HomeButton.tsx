import { router } from 'expo-router';
import { AccessibleButton } from '@/components';
import { strings } from '@/i18n';

export function HomeButton({ compact = false }: { compact?: boolean }) {
  return (
    <AccessibleButton
      variant={compact ? 'plain' : 'secondary'}
      text={compact ? '' : undefined}
      style={compact ? { marginBottom: 0 } : undefined}
      icon="home-outline"
      {...strings.onboarding.home}
      onPress={() => router.dismissTo('/welcome')}
      testID="onboarding-home"
    />
  );
}
