import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as FS from 'expo-file-system/legacy';
import reviewed from '../../../../assets/models/scene-models.json';
import { cues } from '@/cues';
import { deleteModel, refreshModels, useModels } from '../models';
import { sceneModelDirectory } from '../modelStore';
import { discardUnpacked, unpackSceneModel } from '../unpack';

jest.mock('@/cues', () => ({ cues: { say: jest.fn() } }));
jest.mock('../../../../modules/lumi-model-files', () => ({
  prepareModelDirectory: jest.fn(async () => {}),
  hashModelFile: jest.fn(),
  cancelModelHash: jest.fn(),
}));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  bundleDirectory: 'file:///llumi.app/',
  getFreeDiskStorageAsync: jest.fn(async () => 10e9),
  getInfoAsync: jest.fn(async () => ({ exists: false })),
  readDirectoryAsync: jest.fn(async () => []),
  deleteAsync: jest.fn(async () => {}),
  copyAsync: jest.fn(async () => {}),
  moveAsync: jest.fn(async () => {}),
  readAsStringAsync: jest.fn(async () => {
    throw new Error('missing');
  }),
}));
const extra = Constants.expoConfig?.extra;
const names = reviewed.standard.files.map((file) => file.name);
const check = jest.fn();
const standard = async () => {
  await refreshModels();
  return useModels.getState().installed.standard!;
};
beforeEach(() => {
  jest.clearAllMocks();
  useModels.setState({ installed: {} });
  Constants.expoConfig!.extra = { ...extra, bundledScene: true };
});
afterEach(() => {
  jest.restoreAllMocks();
  Constants.expoConfig!.extra = extra;
});

it('needs no download when the model is included, and it cannot be deleted', async () => {
  expect((await standard()).files.map((file) => file.name)).toEqual(names);
  expect(useModels.getState().installed.detailed).toBeUndefined();
  await expect(deleteModel('standard')).rejects.toThrow('bundled');
  Constants.expoConfig!.extra = { ...extra, bundledScene: false };
  await refreshModels();
  expect(useModels.getState().installed.standard).toBeUndefined();
});
it('reads the model inside the iPhone app and removes an older downloaded copy', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await unpackSceneModel(await standard(), check);
  expect(sceneModelDirectory('standard')).toBe('file:///llumi.app/');
  expect(sceneModelDirectory('detailed')).toBe('file:///docs/scene-models/detailed/');
  expect(FS.deleteAsync).toHaveBeenCalledWith('file:///docs/scene-models/standard/', {
    idempotent: true,
  });
  expect(FS.copyAsync).not.toHaveBeenCalled();
});
it('copies the model once on Android, says so, and reuses the copy', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const manifest = await standard();
  await unpackSceneModel(manifest, check);
  expect(cues.say).toHaveBeenCalledTimes(1);
  expect(jest.mocked(FS.copyAsync).mock.calls.map(([options]) => options.from)).toEqual(
    names.map((name) => `asset:///scene-model/${name}`),
  );
  expect(FS.moveAsync).toHaveBeenLastCalledWith({
    from: `file:///docs/scene-models/standard/${names[1]}.part`,
    to: `file:///docs/scene-models/standard/${names[1]}`,
  });
  jest.mocked(FS.copyAsync).mockClear();
  jest.mocked(FS.getInfoAsync).mockImplementation(
    async (uri) =>
      ({
        exists: true,
        isDirectory: false,
        size: manifest.files.find((file) => uri.endsWith(`/${file.name}`))?.bytes,
      }) as FS.FileInfo,
  );
  await unpackSceneModel(manifest, check);
  expect(FS.copyAsync).not.toHaveBeenCalled();
  jest.mocked(FS.getInfoAsync).mockResolvedValue({ exists: false } as FS.FileInfo);
});
it('frees the space of the model an earlier version used', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const manifest = await standard();
  jest.mocked(FS.getInfoAsync).mockResolvedValueOnce({ exists: true } as FS.FileInfo);
  jest
    .mocked(FS.readDirectoryAsync)
    .mockResolvedValueOnce([names[0], 'SmolVLM2-500M-Video-Instruct-Q8_0.gguf', 'ready.json']);
  await unpackSceneModel(manifest, check);
  expect(jest.mocked(FS.deleteAsync).mock.calls.map(([uri]) => uri)).toEqual([
    'file:///docs/scene-models/standard/SmolVLM2-500M-Video-Instruct-Q8_0.gguf',
  ]);
});
it('removes a damaged Android copy but never touches the iPhone app', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await discardUnpacked('standard', names[0]);
  expect(FS.deleteAsync).not.toHaveBeenCalled();
  jest.replaceProperty(Platform, 'OS', 'android');
  await discardUnpacked('standard', names[0]);
  expect(FS.deleteAsync).toHaveBeenCalledWith(`file:///docs/scene-models/standard/${names[0]}`, {
    idempotent: true,
  });
});
it('does not start copying without enough space', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const manifest = await standard();
  jest.mocked(FS.getFreeDiskStorageAsync).mockResolvedValueOnce(manifest.bytes);
  await expect(unpackSceneModel(manifest, check)).rejects.toThrow('capacity');
  expect(FS.copyAsync).not.toHaveBeenCalled();
});
