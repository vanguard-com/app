import * as FileSystem from 'expo-file-system/legacy';
import { cues } from '@/cues';
import { strings } from '@/i18n';
import { prepareModelDirectory } from '../../../modules/lumi-model-files';
import type { ModelManifest } from './catalog';
import { isBundled, modelDirectory, readsFromApp } from './modelStore';

/** Android: copy the model out of the app the first time a description is asked for. */
export async function unpackSceneModel(manifest: ModelManifest, check: () => void) {
  if (!isBundled(manifest.kind) || readsFromApp(manifest.kind)) return;
  const dir = modelDirectory(manifest.kind);
  // An update can bring a different model. The old copy takes up hundreds of MB and is never read again.
  const wanted = new Set<string>(manifest.files.map((file) => file.name));
  const present = (await FileSystem.getInfoAsync(dir)).exists
    ? await FileSystem.readDirectoryAsync(dir)
    : [];
  for (const name of present)
    if (/\.gguf(\.part)?$/.test(name) && !wanted.has(name))
      await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
  const missing = [];
  for (const file of manifest.files) {
    const info = await FileSystem.getInfoAsync(`${dir}${file.name}`);
    if (!info.exists || info.isDirectory || info.size !== file.bytes) missing.push(file);
  }
  if (!missing.length) return;
  const needed = missing.reduce((sum, file) => sum + file.bytes, 0);
  if ((await FileSystem.getFreeDiskStorageAsync()) < needed + 200e6) throw new Error('capacity');
  check();
  cues.say({
    id: 'scene.unpacking',
    category: 'background',
    text: strings.background.unpacking,
    force: true,
  });
  await prepareModelDirectory(dir);
  for (const file of missing) {
    const part = `${dir}${file.name}.part`;
    await FileSystem.copyAsync({ from: `asset:///scene-model/${file.name}`, to: part });
    await FileSystem.moveAsync({ from: part, to: `${dir}${file.name}` });
    check();
  }
}

/** A damaged copy is removed, so the next request makes a fresh one. */
export async function discardUnpacked(kind: ModelManifest['kind'], name: string) {
  if (isBundled(kind) && !readsFromApp(kind))
    await FileSystem.deleteAsync(`${modelDirectory(kind)}${name}`, { idempotent: true });
}
