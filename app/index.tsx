import { useState } from 'react';
import { Redirect } from 'expo-router';
import { unsavedRecording } from '@/features/recording/files';
import { useSession } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';

/** New users settle every approval first. A clip left unsaved comes back. Others start at Home. */
export default function Index() {
  const reviewed = useSettings((s) => s.permissionsReviewed);
  const [unsaved] = useState(() => {
    const clip = reviewed ? unsavedRecording() : null;
    if (clip) useSession.setState({ lastRecording: clip });
    return clip;
  });
  if (!reviewed) return <Redirect href={{ pathname: '/permissions', params: { first: '1' } }} />;
  return <Redirect href={unsaved ? '/review' : '/welcome'} />;
}
