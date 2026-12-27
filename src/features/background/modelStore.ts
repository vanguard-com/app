import { create } from 'zustand';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import type { SceneModel } from '@/store/settingsStore';
import type { ModelManifest } from './catalog';
export interface ModelState {
  installed: Partial<Record<SceneModel, ModelManifest>>;
  phase: 'idle' | 'downloading' | 'verifying';
  downloading: SceneModel | null;
  progress: number;
}
export const useModels = create<ModelState>(() => ({
  installed: {},
  phase: 'idle',
  downloading: null,
  progress: 0,
}));
const root = () => {
  if (!FileSystem.documentDirectory) throw new Error('Documents unavailable');
  return `${FileSystem.documentDirectory}scene-models/`;
};
export const modelDirectory = (kind: SceneModel) => `${root()}${kind}/`;
/** Store and test builds include the standard model. */
export const isBundled = (kind: SceneModel) =>
  kind === 'standard' && Constants.expoConfig?.extra?.bundledScene === true;
/** iPhone reads the model inside the app. Android cannot, so it needs one copy in app storage. */
export const readsFromApp = (kind: SceneModel) => isBundled(kind) && Platform.OS === 'ios';
export const sceneModelDirectory = (kind: SceneModel) =>
  readsFromApp(kind) ? (FileSystem.bundleDirectory ?? '') : modelDirectory(kind);
