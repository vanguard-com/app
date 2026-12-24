import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';

import { ensurePhotosPermission } from '@/features/permissions/permissions';
import { useRecordingHistory } from '@/store/recordingHistory';
import type { RecordingInfo } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';
import { keepVideoStart } from '../../../modules/lumi-video-trim';

// Recordings live in the app's documents folder until retaken or deleted.
const RECORDINGS_DIR = 'recordings';

function toUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`;
}

/** Move a finished recording from the camera's temp folder into Lumi's storage. */
export function keepRecording(tempPath: string, now = new Date()): string {
  const dir = new Directory(Paths.document, RECORDINGS_DIR);
  dir.create({ intermediates: true, idempotent: true });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const file = new File(toUri(tempPath));
  const extension = file.extension || '.mp4';
  const target = new File(dir, `lumi-${stamp}${extension}`);
  file.move(target);
  return target.uri;
}

/** Cut the last moments off a kept recording. A failure keeps the full clip. */
export async function trimRecording(uri: string, keepMs: number): Promise<boolean> {
  try {
    await keepVideoStart(uri, keepMs);
    return true;
  } catch (error) {
    console.warn('Could not trim recording', error);
    return false;
  }
}

export function deleteRecording(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('Could not delete recording', error);
  }
}

/** A clip still waiting for Save, Share or Retake, e.g. after llumi closed on the Review screen. */
export function unsavedRecording(): RecordingInfo | null {
  const last = useRecordingHistory.getState().recordings[0];
  if (!last || last.savedToPhotos) return null;
  try {
    // iOS can move the app's folder during an update, so look the clip up by name.
    const file = new File(Paths.document, RECORDINGS_DIR, last.uri.split('/').pop() ?? '');
    return file.exists ? { ...last, uri: file.uri } : null;
  } catch (error) {
    console.warn('Could not look for an unsaved recording', error);
    return null;
  }
}

export type SaveResult = 'saved' | 'denied' | 'failed';

/** Save to the phone's photo library. Asks for add-only access the first time. */
export async function saveToPhotos(
  uri: string,
  retry = false,
  signal?: AbortSignal,
): Promise<SaveResult> {
  try {
    if (
      !(await ensurePhotosPermission(
        signal,
        retry,
        retry || !useSettings.getState().permissionsReviewed,
      ))
    )
      return 'denied';
    // Permission checks/explanations honor cancellation. An already displayed native dialog
    // can deactivate the app; honor its eventual grant and finish that requested save.
    await MediaLibrary.saveToLibraryAsync(uri);
    return 'saved';
  } catch (error) {
    console.warn('Could not save to Photos', error);
    return 'failed';
  }
}
