import { router, type Href } from 'expo-router';

import { AccessibleButton, Screen, ScreenHeader, type IconName } from '@/components';
import { strings } from '@/i18n';
import { useTheme } from '@/theme';

// 4 groups with at most 4 controls each, plus Approvals.
const GROUPS: { key: keyof typeof strings.settings.groups; href: Href; icon: IconName }[] = [
  { key: 'sound', href: '/settings/sound', icon: 'volume-high-outline' },
  { key: 'feedback', href: '/settings/feedback', icon: 'pulse-outline' },
  { key: 'camera', href: '/settings/recording', icon: 'camera-outline' },
  { key: 'more', href: '/settings/more', icon: 'settings-outline' },
];

export default function SettingsHome() {
  const { spacing } = useTheme();
  const t = strings.settings;

  return (
    <Screen>
      <ScreenHeader title={t.title} />
      <AccessibleButton
        navigation
        icon="shield-checkmark-outline"
        label={strings.permissions.title}
        hint={strings.permissions.detailHint}
        onPress={() => router.push('/settings/permissions')}
        style={{ marginBottom: spacing.md }}
        testID="setting-permissions"
      />
      {GROUPS.map(({ key, href, icon }) => (
        <AccessibleButton
          navigation
          icon={icon}
          key={key}
          label={t.groups[key].label}
          hint={t.groups[key].hint}
          onPress={() => router.push(href)}
          style={{ marginBottom: spacing.md }}
          testID={`settings-group-${key}`}
        />
      ))}
    </Screen>
  );
}
