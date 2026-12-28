import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibleButton, Screen, ScreenHeader } from '@/components';
import { strings } from '@/i18n';
import { refreshModels } from '@/features/background/models';
export default function ModelsScreen() {
  const t = strings.background;
  useEffect(() => {
    void refreshModels();
  }, []);
  return (
    <Screen>
      <ScreenHeader title={t.models.label} />
      {(['standard', 'detailed'] as const).map((model) => (
        <AccessibleButton
          navigation
          key={model}
          icon="cube-outline"
          label={t.modelNames[model]}
          hint={t.modelHints[model]}
          onPress={() => router.push({ pathname: '/settings/scene-model', params: { model } })}
        />
      ))}
      <AccessibleButton
        navigation
        icon="download-outline"
        label={t.downloads.label}
        hint={t.downloads.hint}
        onPress={() => router.push('/settings/downloads')}
      />
    </Screen>
  );
}
