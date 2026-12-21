import { router } from 'expo-router';
import { AccessibleButton } from '@/components';
import { strings } from '@/i18n';

export function HomeButton() {
  return (
    <AccessibleButton
      icon="home-outline"
      {...strings.onboarding.home}
      onPress={() => router.dismissTo('/welcome')}
      testID="onboarding-home"
    />
  );
}
