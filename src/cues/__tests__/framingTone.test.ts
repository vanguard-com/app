import { CueEngine } from '../engine';
import { GUIDE_TONES, MIN_GUIDE_INTERVAL_MS } from '../guideTones';

describe('framing tone audio policy', () => {
  function setup() {
    const adapters = {
      speech: { speak: jest.fn(), stop: jest.fn() },
      announce: jest.fn(),
      playEarcon: jest.fn(),
      playHaptic: jest.fn(),
      playTone: jest.fn(),
    };
    const engine = new CueEngine(adapters, () => 1000);
    return { engine, adapters };
  }
  it('sends pan and pitch through the shared engine', () => {
    const { engine, adapters } = setup();
    expect(engine.guideTone({ frequency: 600, pan: -0.5, durationS: 0.08 })).toBe(true);
    expect(adapters.playTone).toHaveBeenCalledWith({
      frequency: 600,
      pan: -0.5,
      durationS: 0.08,
      volume: 0.8 * 0.35,
    });
    expect(engine.guideTone({ frequency: 600, pan: 0, durationS: 0.08 })).toBe(false);
    engine.dispose();
  });
  it('gives every direction its own beep count or pitch, so a phone speaker is enough', () => {
    const heard = Object.values(GUIDE_TONES).map((tone) => {
      const { engine, adapters } = setup();
      expect(engine.guideTone(tone)).toBe(true);
      const calls = adapters.playTone.mock.calls.map(([call]) => call);
      expect(calls).toHaveLength(tone.beeps);
      calls.slice(1).forEach((call, i) => {
        expect(call.startInS).toBeGreaterThan((calls[i].startInS ?? 0) + call.durationS);
      });
      const last = calls.at(-1)!;
      expect(((last.startInS ?? 0) + last.durationS) * 1000).toBeLessThan(MIN_GUIDE_INTERVAL_MS);
      engine.dispose();
      return `${calls.length} x ${calls[0].frequency}`;
    });
    expect(new Set(heard).size).toBe(heard.length);
  });
  it.each(['earphonesOnly', 'vibration', 'videoOnly'] as const)(
    'beeps on the speaker during a take without a microphone: %s',
    (recordingCues) => {
      const { engine, adapters } = setup();
      engine.configure({ isRecording: true, recordingCues, earphonesConnected: false });
      expect(engine.guideTone(GUIDE_TONES.left)).toBe(false);
      engine.configure({ guidedVideoOnly: true });
      expect(engine.guideTone(GUIDE_TONES.left)).toBe(true);
      expect(adapters.playTone).toHaveBeenCalledTimes(1);
      engine.dispose();
    },
  );
  it.each([
    { isRecording: true, recordingCues: 'earphonesOnly' as const, earphonesConnected: false },
    { isRecording: true, recordingCues: 'pause' as const },
    { cueType: 'voice' as const },
  ])('suppresses tones for %s', (patch) => {
    const { engine, adapters } = setup();
    engine.configure(patch);
    expect(engine.guideTone({ frequency: 440, pan: 0, durationS: 0.08 })).toBe(false);
    expect(adapters.playTone).not.toHaveBeenCalled();
    engine.dispose();
  });
  it('tracks scan tones under lighting so leaving that mode clears their audio lock', () => {
    const { engine } = setup();
    expect(engine.guideTone({ frequency: 440, pan: 1, durationS: 0.08 }, 'lighting')).toBe(true);
    engine.clearCategory('lighting');
    expect(engine.isAudioBusy()).toBe(false);
    engine.dispose();
  });
  it('stops framing speech when leaving the camera without interrupting system messages', () => {
    const { engine, adapters } = setup();
    engine.say({ id: 'framing.left', category: 'framing', text: 'Move phone left.' });
    engine.clearCategory('framing');
    expect(adapters.speech.stop).toHaveBeenCalledTimes(1);
    engine.say({ id: 'sys.saved', category: 'system', text: 'Saved.' });
    engine.clearCategory('framing');
    expect(adapters.speech.stop).toHaveBeenCalledTimes(1);
    engine.dispose();
  });
});
