import { Redirect } from 'expo-router';
import { useSettings } from '@/store/settingsStore';

/** New users settle every approval first. Everyone else starts at Home. */
export default function Index() {
  const reviewed = useSettings((s) => s.permissionsReviewed);
  return (
    <Redirect href={reviewed ? '/welcome' : { pathname: '/permissions', params: { first: '1' } }} />
  );
}
