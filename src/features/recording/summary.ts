import { strings } from '@/i18n';
import type { RecordingInfo } from '@/store/sessionStore';

export interface ResultRow {
  label: string;
  value: string;
  /** Short advice shown under the value, e.g. "Speak louder". */
  tip?: string;
}

export interface RecordingResults {
  rows: ResultRow[];
  /** Labels of results that were not measured, listed once instead of a row each. */
  missing: string[];
}

const r = strings.review.results;

/** Review results as short rows. Coverage only: a stalled detector never claims the whole video. */
export function recordingResults(recording: RecordingInfo, detailed: boolean): RecordingResults {
  const rows: ResultRow[] = [];
  const missing: string[] = [];
  const percent = (label: string, value: number | null | undefined, tip?: string) => {
    if (value == null) missing.push(label);
    else rows.push({ label, value: r.share(value), tip });
  };

  rows.push({ label: r.length, value: strings.common.duration(recording.durationMs / 1000) });
  if (!recording.hasAudio) rows.push({ label: r.sound, value: r.noSound });

  const framing = recording.recordingSummary;
  percent(r.inFrame, framing?.inFramePercent);
  percent(r.lighting, framing?.goodLightingPercent);
  if (framing && framing.darkTailMs >= 1000)
    rows.push({ label: r.darkEnd, value: strings.common.duration(framing.darkTailMs / 1000) });

  const feedback = recording.feedbackSummary;
  if (feedback) {
    percent(r.facing, feedback.eyeContactPercent);
    percent(r.smiling, feedback.smilingPercent);
    percent(r.upright, feedback.goodPosturePercent);
  }

  const voice = recording.voiceSummary;
  if (voice) {
    percent(
      r.volume,
      voice.quietPercent,
      voice.quietPercent != null && voice.quietPercent >= 30 ? r.speakLouder : undefined,
    );
    if (voice.wordsPerMinute == null) missing.push(r.pace);
    else
      rows.push({
        label: r.pace,
        value: r.wordsPerMinute(voice.wordsPerMinute),
        tip:
          voice.wordsPerMinute < 130
            ? r.speedUp
            : voice.wordsPerMinute > 160
              ? r.slowDown
              : undefined,
      });
    if (voice.monotone == null || voice.pitchVariationSemitones == null) missing.push(r.tone);
    else
      rows.push({
        label: r.tone,
        value: r.semitones(voice.pitchVariationSemitones),
        tip: detailed && voice.monotone ? r.flat : undefined,
      });
  }
  return { rows, missing };
}

/** Spoken form of the same rows, e.g. "Length 7 seconds. Facing camera 79%." */
export function recordingSummary(recording: RecordingInfo, detailed: boolean): string {
  const { rows, missing } = recordingResults(recording, detailed);
  return [
    ...rows.map((row) => `${r.spoken(row.label, row.value)}${row.tip ? ` ${row.tip}.` : ''}`),
    missing.length ? r.spokenMissing(missing.map((name) => name.toLowerCase())) : '',
  ]
    .filter(Boolean)
    .join(' ');
}
