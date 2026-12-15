import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useSettings } from '@/store/settingsStore';
import { useScreenReaderEnabled } from '@/utils/accessibility';

import { watchEarphones } from './audioRoute';
import { cues } from './index';

/** Keeps the cue engine in step with settings, screen reader and earphones. */
export function useCueEngineSync(): void {
  const verbosity = useSettings((s) => s.verbosity);
  const cueType = useSettings((s) => s.cueType);
  const voiceRate = useSettings((s) => s.voiceRate);
  const cueVolume = useSettings((s) => s.cueVolume);
  const recordingCues = useSettings((s) => s.recordingCues);
  const screenReaderOn = useScreenReaderEnabled();
  // useRecorder owns the capture boundary synchronously. A late React effect must never
  // reopen the speaker while the native recorder is starting or stopping.
  useEffect(
    () => watchEarphones((earphonesConnected) => cues.configure({ earphonesConnected })),
    [],
  );

  useEffect(() => {
    cues.configure({
      verbosity,
      cueType,
      voiceRate,
      cueVolume,
      recordingCues,
      screenReaderOn,
      screenReaderVoice: Platform.OS === 'ios',
    });
  }, [verbosity, cueType, voiceRate, cueVolume, recordingCues, screenReaderOn]);
}
