import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import Constants from 'expo-constants';
import { useModels } from '@/features/background/models';
import type { ModelManifest } from '@/features/background/catalog';
import { useSettings } from '@/store/settingsStore';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  deleteAsync: jest.fn(async () => {}),
  readAsStringAsync: jest.fn(async () => {
    throw new Error('missing');
  }),
}));
const extra = Constants.expoConfig?.extra;
beforeEach(() => {
  useSettings.getState().reset();
  Constants.expoConfig!.extra = { ...extra, bundledScene: true };
});
afterEach(() => {
  Constants.expoConfig!.extra = extra;
  act(() => useModels.setState({ installed: {} }));
});

it('shows no model buttons while the included model is in use', async () => {
  renderRouter('./app', { initialUrl: '/settings/scene-model' });
  await act(async () => {});
  expect(screen.getByText('In use. Included with llumi. No download needed.')).toBeTruthy();
  for (const name of ['Use this model', 'Download model', 'Delete model'])
    expect(screen.queryByRole('button', { name })).toBeNull();
});
it('offers the included model again once the stronger one is in use', async () => {
  renderRouter('./app', { initialUrl: '/settings/scene-model' });
  await act(async () => {});
  act(() => {
    useModels.setState((s) => ({
      installed: { ...s.installed, detailed: { kind: 'detailed' } as ModelManifest },
    }));
    useSettings.getState().update({ sceneModel: 'detailed' });
  });
  fireEvent.press(screen.getByRole('button', { name: 'Use this model' }));
  expect(useSettings.getState().sceneModel).toBe('standard');
  expect(screen.queryByRole('button', { name: 'Use this model' })).toBeNull();
});
