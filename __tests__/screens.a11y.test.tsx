import { fireEvent, within } from '@testing-library/react-native';
import * as Native from 'react-native';
import { useFrameOutput } from 'react-native-vision-camera';

import { act, renderRouter, screen } from 'expo-router/testing-library';

import { cues } from '@/cues';
import { useVoiceCommands } from '@/features/voice/useVoiceCommands';
import { useSession } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';

jest.mock('@/features/voice/useVoiceCommands', () => ({ useVoiceCommands: jest.fn() }));

const INTERACTIVE_ROLES = ['button', 'switch', 'adjustable', 'link'] as const;

// The camera has one status preview and eight controls.
const SCREENS: { url: string; maxControls: number; minControls?: number }[] = [
  { url: '/welcome', maxControls: 4, minControls: 4 },
  { url: '/tutorial', maxControls: 5 },
  { url: '/permissions', maxControls: 6 },
  { url: '/camera', maxControls: 9, minControls: 9 },
  { url: '/composition', maxControls: 4 },
  { url: '/subject', maxControls: 4 },
  { url: '/review', maxControls: 4 },
  { url: '/playback', maxControls: 4 },
  { url: '/benchmark', maxControls: 4 },
  { url: '/settings', maxControls: 5 },
  { url: '/settings/sound', maxControls: 4 },
  { url: '/settings/feedback', maxControls: 4 },
  { url: '/settings/feedback-types', maxControls: 4 },
  { url: '/settings/recording', maxControls: 5 },
  { url: '/settings/framing', maxControls: 4 },
  { url: '/settings/permissions', maxControls: 4 },
  { url: '/settings/permission', maxControls: 4 },
  { url: '/settings/more', maxControls: 4 },
  { url: '/settings/models', maxControls: 4 },
  { url: '/settings/downloads', maxControls: 4 },
  { url: '/settings/information', maxControls: 4 },
  { url: '/settings/scene-model', maxControls: 4 },
  // Version is an accessible button; five activations toggle the hidden debug overlay.
  { url: '/settings/about', maxControls: 4, minControls: 0 },
];

function interactiveElements() {
  return INTERACTIVE_ROLES.flatMap((role) => screen.queryAllByRole(role));
}

describe.each(SCREENS)('$url', ({ url, maxControls, minControls = 1 }) => {
  let pathname = '';
  beforeEach(async () => {
    useSettings.getState().reset();
    useSettings.getState().update({ onboardingComplete: true });
    const session = useSession.getState();
    session.setLastRecording({
      uri: 'file:///recording.mp4',
      durationMs: 10000,
      hasAudio: true,
      savedToPhotos: true,
    });
    if (url === '/playback' || url === '/review')
      useSettings.getState().update({ liveFeedback: true });
    if (url === '/benchmark') useSettings.getState().update({ debugOverlay: true });
    pathname = renderRouter('./app', { initialUrl: url }).getPathname();
    // Let async permission checks settle so state updates happen inside act().
    await act(async () => {});
  });

  it('renders the expected route', () => {
    expect(pathname).toBe(url);
  });

  it(`has at most ${maxControls} controls besides Back`, () => {
    const controls = interactiveElements().filter((el) => el.props.testID !== 'header-back');
    expect(controls.length).toBeGreaterThanOrEqual(minControls);
    expect(controls.length).toBeLessThanOrEqual(maxControls);
  });

  it('gives every control a label, role and hint', () => {
    for (const el of interactiveElements()) {
      expect(el.props.accessibilityLabel).toEqual(expect.any(String));
      expect(el.props.accessibilityLabel.length).toBeGreaterThan(0);
      expect(el.props.accessibilityRole).toEqual(expect.any(String));
      expect(el.props.accessibilityHint).toEqual(expect.any(String));
      expect(el.props.accessibilityHint.length).toBeGreaterThan(0);
    }
  });

  it('keeps every control at least 60 points in each direction', () => {
    for (const element of interactiveElements()) {
      const style = Native.StyleSheet.flatten(element.props.style);
      expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(60);
      expect(style.minWidth ?? style.width).toBeGreaterThanOrEqual(60);
    }
  });
});

describe('large text and short camera layouts', () => {
  afterEach(() => jest.restoreAllMocks());
  it.each([false, true])(
    'draws glass unless the phone reduces transparency: %s',
    async (reduce) => {
      jest.spyOn(Native.AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(reduce);
      renderRouter('./app', { initialUrl: '/camera' });
      await act(async () => {});
      const hidden = { includeHiddenElements: true };
      if (reduce) expect(screen.queryAllByTestId('glass', hidden)).toHaveLength(0);
      else expect(screen.queryAllByTestId('glass', hidden).length).toBeGreaterThanOrEqual(4);
    },
  );
  it.each([
    { width: 390, height: 844, scale: 3, fontScale: 1 },
    { width: 320, height: 568, scale: 2, fontScale: 1 },
    { width: 375, height: 667, scale: 2, fontScale: 2.5 },
    { width: 375, height: 812, scale: 2, fontScale: 1.25 },
    { width: 320, height: 693, scale: 2, fontScale: 1.35 },
    { width: 812, height: 375, scale: 2, fontScale: 1 },
  ])('keeps all controls in view without adding an analysis output: %j', async (size) => {
    jest
      .spyOn(jest.requireActual<typeof Native>('react-native'), 'useWindowDimensions')
      .mockReturnValue(size);
    useSettings.getState().update({ onboardingComplete: true });
    renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    expect(screen.getByTestId('camera-bar')).toBeTruthy();
    const rail = within(screen.getByTestId('camera-toolbar'));
    // Every phone gets the same bottom bar and shutter row.
    expect(rail.getByTestId('camera-shutter')).toBeTruthy();
    const modes = ['framing', 'lighting', 'feedback', 'background'];
    const widths = modes.map(
      (m) => Native.StyleSheet.flatten(rail.getByTestId('camera-mode-' + m).props.style).width,
    );
    expect(new Set(widths).size).toBe(1);
    // Nothing hides past the edge. Large text makes 2 rows of 2.
    const perRow = size.fontScale > 1.3 ? 2 : 4;
    expect(widths[0] * perRow + 2 * (perRow - 1) + 8).toBeLessThanOrEqual(size.width - 16);
    expect(widths[0]).toBeGreaterThanOrEqual(72);
    for (const name of ['background', 'lighting', 'framing', 'feedback']) {
      fireEvent.press(rail.getByTestId('camera-mode-' + name));
      expect(useSession.getState().mode).toBe(name);
      const strip = screen.getByTestId('camera-bar');
      expect(strip.props.style).toMatchObject({ flexWrap: 'wrap' });
      const actions = within(strip)
        .getAllByRole('button')
        .map((item) => item.props.testID);
      const expectedModes = modes.map((m) => 'camera-mode-' + m);
      expect(actions).toEqual(expectedModes);
      expect(within(strip).queryByTestId('camera-flip')).toBeNull();
      expect(screen.getAllByTestId('camera-flip')).toHaveLength(1);
      // Background adds Describe scene.
      expect(interactiveElements()).toHaveLength(name === 'background' ? 10 : 9);
      for (const m of modes) {
        expect(rail.getByTestId('camera-mode-' + m).props.accessibilityState.selected).toBe(
          m === name,
        );
      }
      for (const label of [
        'Home',
        'Framing',
        'Lighting',
        'Feedback',
        'Background',
        'Flip camera',
        'Tools',
        'Record',
      ]) {
        expect(screen.getAllByText(label)).toHaveLength(1);
      }
      for (const icon of [
        'image-outline',
        'sunny-outline',
        'camera-reverse',
        'scan-outline',
        'pulse-outline',
        'construct-outline',
      ]) {
        expect(screen.getAllByTestId('icon-' + icon, { includeHiddenElements: true })).toHaveLength(
          1,
        );
      }
      expect(screen.queryByText('My face')).toBeNull();
      expect(screen.queryByTestId('camera-scan')).toBeNull();
      expect(screen.queryAllByTestId('camera-describe')).toHaveLength(
        name === 'background' ? 1 : 0,
      );
      expect(within(screen.getByTestId('camera-bar')).queryByTestId('camera-record')).toBeNull();
      expect(
        screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.outputs,
      ).toHaveLength(2);
    }
  });
});

describe('first launch', () => {
  it('sends new users to approvals', async () => {
    useSettings.getState().reset();
    expect(renderRouter('./app', { initialUrl: '/' }).getPathname()).toBe('/permissions');
    await act(async () => {});
  });

  it('opens Home once approvals are settled', async () => {
    useSettings.getState().reset();
    useSettings.getState().update({ permissionsReviewed: true });
    expect(renderRouter('./app', { initialUrl: '/' }).getPathname()).toBe('/welcome');
    await act(async () => {});
  });
});

describe('camera guidance mode controls', () => {
  beforeEach(() => useSettings.getState().reset());
  afterEach(() => {
    act(() => useSession.getState().setRecordingPhase('idle'));
  });
  it('does not reconfigure the analysis output for a spoken lighting request during a recording', async () => {
    useSettings.getState().update({ onboardingComplete: true });
    renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    act(() => useSession.getState().setRecordingPhase('recording'));
    expect(
      within(screen.getByTestId('camera-toolbar')).getByRole('button', { name: 'Stop' }),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('camera-mode-background'));
    expect(screen.getByTestId('camera-home').props.accessibilityState.disabled).toBe(true);
    const command = jest.mocked(useVoiceCommands).mock.calls.at(-1)![1];
    act(() => command({ type: 'checkLighting' }));
    expect(useSession.getState().mode).toBe('framing');
    expect(screen.getByTestId('camera-mode-framing').props.accessibilityState.disabled).toBe(true);
  });
  it('repeats status on a second tap instead of cycling to another mode', async () => {
    const speech = jest.spyOn(cues, 'say');
    renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    for (const name of ['background', 'lighting', 'feedback', 'framing']) {
      const button = screen.getByTestId('camera-mode-' + name);
      fireEvent.press(button);
      fireEvent.press(button);
      expect(useSession.getState().mode).toBe(name);
      expect(speech).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'sys.status' }));
    }
  });
  it('offers lighting and scan without attaching two frame analysis outputs', async () => {
    jest.spyOn(cues, 'say');
    useSettings.getState().update({ onboardingComplete: true });
    renderRouter('./app', { initialUrl: '/camera' });
    await act(async () => {});
    expect(
      screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.outputs,
    ).toHaveLength(2);
    fireEvent.press(screen.getByTestId('camera-mode-lighting'));
    expect(screen.queryByTestId('camera-scan')).toBeNull();
    fireEvent.press(screen.getByTestId('camera-tools'));
    expect(screen.getByTestId('camera-scan').props.accessibilityLabel).toBe('Light scan');
    const outputs = screen.getByTestId('vision-camera', { includeHiddenElements: true }).props
      .outputs;
    expect(outputs).toHaveLength(2);
    expect(outputs).toContain(jest.mocked(useFrameOutput).mock.results.at(-1)!.value);
    expect(screen.getAllByTestId('camera-flip')).toHaveLength(1);
    expect(interactiveElements()).toHaveLength(7);
    fireEvent.press(screen.getByTestId('camera-close-tools'));
    expect(cues.say).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'sys.mode', text: 'Lighting mode', force: true }),
    );
    expect(useSettings.getState().liveFeedback).toBe(false);
    fireEvent.press(screen.getByTestId('camera-mode-feedback'));
    expect(screen.queryByTestId('camera-scan')).toBeNull();
    expect(screen.getByTestId('camera-mode-feedback').props.accessibilityLabel).toBe(
      'Mode: Feedback',
    );
    // Choosing Feedback is the request for feedback.
    expect(useSettings.getState().liveFeedback).toBe(true);
    expect(
      screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.outputs,
    ).toHaveLength(2);
    fireEvent.press(screen.getByTestId('camera-mode-background'));
    expect(screen.getByTestId('camera-mode-background').props.accessibilityLabel).toBe(
      'Mode: Background',
    );
    // Describe scene needs no trip through Tools.
    expect(screen.getByTestId('camera-describe').props.accessibilityLabel).toBe('Describe scene');
    fireEvent.press(screen.getByTestId('camera-tools'));
    expect(screen.getByTestId('camera-describe')).toBeTruthy();
    expect(
      screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.outputs,
    ).toHaveLength(2);
    expect(screen.getAllByTestId('camera-flip')).toHaveLength(1);
    expect(interactiveElements()).toHaveLength(7);
    fireEvent.press(screen.getByTestId('camera-close-tools'));
    fireEvent.press(screen.getByTestId('camera-mode-framing'));
    expect(screen.getByTestId('camera-mode-framing').props.accessibilityLabel).toBe(
      'Mode: Framing',
    );
    expect(
      screen.getByTestId('vision-camera', { includeHiddenElements: true }).props.outputs,
    ).toHaveLength(2);
  });
});
