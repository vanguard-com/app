import * as Speech from 'expo-speech';

import type { SpeechAdapter } from '../engine';

// English only in v1.
const LANGUAGE = 'en';

let stopping: Promise<void> | undefined;

function stopSpeech(): Promise<void> {
  const request = Speech.stop().finally(() => {
    if (stopping === request) stopping = undefined;
  });
  stopping = request;
  return request;
}

// A long native utterance can outlive the queue's safety timeout. Always confirm a stop
// before opening the recorder, including when the queue already considers itself idle.
export async function waitForSpeechStop(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const request = stopping ?? stopSpeech();
  try {
    await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Speech did not stop before recording')), 2000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    if (stopping === request) stopping = undefined;
  }
}

export const expoSpeechAdapter: SpeechAdapter = {
  speak(text, { rate, volume, onDone }) {
    Speech.speak(text, {
      language: LANGUAGE,
      rate,
      volume,
      // Share Lumi's audio session so speech follows earphones / loudspeaker routing.
      useApplicationAudioSession: true,
      onDone,
      onStopped: onDone,
      onError: () => onDone(),
    });
  },
  stop() {
    void stopSpeech().catch(() => {});
  },
};
