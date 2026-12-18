import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useIsFocused } from 'expo-router';
import { ExpoSpeechRecognitionModule as speech } from 'expo-speech-recognition';
import { IOS_SESSION, applyAudioSession } from '@/audio/audioSession';
import { cues, waitForPreviewAudio } from '@/cues';
import {
  ensureMicrophonePermission,
  ensureSpeechPermission,
} from '@/features/permissions/permissions';
import { releaseWhenStopped } from '@/features/feedback/recognizerShutdown';
import { claimSpeech } from '@/features/voice/speechLease';
import { useSession } from '@/store/sessionStore';
import { describeShot, suggestShot, type Composition } from './composition';

import { strings } from '@/i18n';
const { unavailable, retry, denied, listening, preparing, suggestion } = strings.shot;
// One explicit, short dictation. Never send creative descriptions to a network recognizer.
export function useShotSpeech(onSuggestion: (shot: Composition) => void) {
  const focused = useIsFocused();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const cancel = useRef<(() => void) | null>(null);
  const stop = useCallback(() => cancel.current?.(), []);
  useEffect(() => {
    if (!focused) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') stop();
    });
    return () => {
      sub.remove();
      stop();
      cues.clearIds(['shot.result']);
    };
  }, [focused, stop]);

  const start = async () => {
    if (!focused || cancel.current || useSession.getState().recordingPhase !== 'idle') return;
    const controller = new AbortController();
    const subscriptions: { remove: () => void }[] = [];
    let release: (() => void) | undefined;
    let started = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (text = '', shot?: Composition) => {
      if (controller.signal.aborted) return;
      controller.abort();
      cancel.current = null;
      clearTimeout(timer);
      subscriptions.forEach((s) => s.remove());
      if (started) {
        try {
          speech.abort();
        } catch {
          /* Already stopped. */
        }
        applyAudioSession();
      }
      if (started && release) releaseWhenStopped(release);
      else release?.();
      setBusy(false);
      setMessage(text);
      if (shot) onSuggestion(shot);
      if (text) cues.say({ id: 'shot.result', category: 'system', text, force: true });
    };
    cancel.current = () => finish();
    setBusy(true);
    setMessage(preparing);
    try {
      release = claimSpeech('shot');
      cues.clear();
      await waitForPreviewAudio();
      if (controller.signal.aborted) return;
      if (
        !speech.supportsOnDeviceRecognition() ||
        (Platform.OS === 'android' && Platform.Version < 33)
      )
        return finish(unavailable);
      if (
        !(await ensureMicrophonePermission(controller.signal)) ||
        !(await ensureSpeechPermission(controller.signal))
      )
        return finish(denied);
      let lang = 'en-US';
      if (Platform.OS === 'android') {
        const { installedLocales } = await speech.getSupportedLocales({});
        const english = installedLocales.find((l) => /^en(-|$)/i.test(l));
        if (!english) return finish(unavailable);
        lang = english;
      }
      if (controller.signal.aborted) return;
      if (AppState.currentState !== 'active' || useSession.getState().recordingPhase !== 'idle')
        return finish();
      subscriptions.push(
        speech.addListener('result', (event) => {
          if (!event.isFinal) return;
          const shot = suggestShot(event.results[0]?.transcript ?? '');
          if (!shot) return finish(retry);
          finish(suggestion(describeShot(shot)), shot);
        }),
      );
      subscriptions.push(
        speech.addListener('error', (e) =>
          finish(e.error === 'language-not-supported' ? unavailable : retry),
        ),
      );
      subscriptions.push(speech.addListener('end', () => finish(retry)));
      timer = setTimeout(() => finish(retry), 15000);
      started = true;
      setMessage(listening);
      cues.say({ id: 'shot.ready', category: 'system', haptic: 'single', force: true });
      speech.start({
        lang,
        continuous: false,
        interimResults: false,
        requiresOnDeviceRecognition: true,
        iosTaskHint: 'dictation',
        iosCategory: {
          category: IOS_SESSION.category,
          categoryOptions: [...IOS_SESSION.options],
          mode: IOS_SESSION.mode,
        },
      });
    } catch {
      finish(unavailable);
    }
  };
  return { busy, message, start, stop, clear: () => setMessage('') };
}
