import {
  analyseBox,
  AutoZoom,
  chooseTarget,
  exitDirection,
  FramingTracker,
  previewBox,
  smoothBox,
  validBox,
} from '../model';

const centered = { x: 0.35, y: 0.3, width: 0.3, height: 0.4 };

describe('framing geometry', () => {
  it('accepts only finite positive boxes', () => {
    expect(validBox(centered)).toBe(true);
    expect(validBox({ ...centered, width: 0 })).toBe(false);
    expect(validBox({ ...centered, x: NaN })).toBe(false);
    expect(analyseBox(null, false).state).toBe('searching');
  });
  it('fits the entire box inside the safe zone', () => {
    expect(analyseBox(centered, false).state).toBe('good');
    expect(analyseBox({ ...centered, x: 0.02 }, false).state).toBe('left');
    expect(analyseBox({ x: 0.2, y: 0.12, width: 0.58, height: 0.76 }, false).state).toBe('good');
  });
  it.each([false, true])('supports explicit horizontal reversal=%s', (mirrored) => {
    const r = analyseBox({ ...centered, x: 0.75 }, mirrored);
    expect(r.state).toBe(mirrored ? 'left' : 'right');
    expect(Math.sign(r.pan)).toBe(mirrored ? -1 : 1);
    expect(analyseBox({ ...centered, y: 0.02 }, mirrored).state).toBe('up');
    expect(analyseBox({ ...centered, y: 0.7 }, mirrored).state).toBe('down');
  });
  it('does not reverse an already mirrored front-camera preview a second time', () => {
    const visibleRight = { ...centered, x: 0.75 };
    expect(analyseBox(visibleRight, false).state).toBe('right');
    expect(analyseBox(visibleRight, false).pan).toBeGreaterThan(0);
  });
  it('uses high pitch for up, low for down and faster beeps nearer centre', () => {
    expect(analyseBox({ ...centered, x: 0.2 }, false).intervalMs).toBeLessThan(
      analyseBox({ ...centered, x: -0.2 }, false).intervalMs,
    );
  });
  it('reports every clipped edge without clamping the evidence', () => {
    const r = analyseBox({ x: -0.1, y: -0.1, width: 1.2, height: 1.2 }, false);
    expect(r.edges).toEqual(['left', 'right', 'top', 'bottom']);
    expect(r.state).toBe('back');
    expect(r.status).toBe('problem');
  });
  it('asks for distance changes rather than chasing an impossible safe-zone fit', () => {
    expect(analyseBox({ x: 0.05, y: 0.1, width: 0.9, height: 0.8 }, false).state).toBe('back');
    expect(analyseBox({ x: 0.45, y: 0.45, width: 0.1, height: 0.1 }, false).state).toBe('closer');
  });
  it('accepts a selfie at arm’s length and brings a cut side in first', () => {
    // A tester's 2 screenshots. Both said "Too close. Move phone back."
    const centred = { x: 0.14, y: 0.27, width: 0.78, height: 0.37 };
    expect(analyseBox(centred, false)).toMatchObject({ state: 'good', status: 'good' });
    expect(analyseBox({ ...centred, x: -0.29 }, false)).toMatchObject({
      state: 'left',
      status: 'problem',
    });
    // An earlier selfie touching the right edge.
    const face = { x: 0.24, y: 0.31, width: 0.76, height: 0.5 };
    expect(analyseBox(face, false).state).toBe('right');
    expect(analyseBox({ ...face, x: 0.7, width: 0.35 }, false).state).toBe('right');
  });
  it('has an exit tolerance but requires a strict initial fit', () => {
    const b = { ...centered, x: 0.09 };
    expect(analyseBox(b, false, 0.8, true).state).toBe('good');
    expect(analyseBox(b, false, 0.8, false).state).toBe('left');
  });
  it('maps all corners for rotated/cropped previews and preserves out-of-frame edges', () => {
    const mapped = previewBox(
      { x: 10, y: 20, width: 30, height: 40 },
      { width: 100, height: 200 },
      (p) => ({ x: 100 - p.y, y: p.x }),
    );
    expect(mapped?.x).toBeCloseTo(0.4);
    expect(mapped?.y).toBeCloseTo(0.05);
    expect(mapped?.width).toBeCloseTo(0.4);
    expect(mapped?.height).toBeCloseTo(0.15);
    expect(previewBox(centered, { width: 0, height: 0 }, (p) => p)).toBeNull();
    const b = previewBox(
      { x: -10, y: 20, width: 30, height: 40 },
      { width: 100, height: 100 },
      (p) => p,
    );
    expect(b?.x).toBe(-0.1);
  });
});

describe('stable tracking', () => {
  it('holds the selected ID even when a larger bystander enters', () => {
    const original = { id: 1, box: centered };
    const other = { id: 2, box: { ...centered, width: 0.6 } };
    expect(chooseTarget([other, original], original)).toBe(original);
    expect(chooseTarget([other], original)).toBeNull();
    expect(chooseTarget([other, original], null)).toBe(other);
  });
  it('keeps a face whose ID changes in place, but never a bystander', () => {
    const previous = { id: 1, box: centered };
    const same = { id: 2, box: { ...centered, x: 0.38 } };
    expect(chooseTarget([same], previous)).toBe(same);
    expect(chooseTarget([{ id: 2, box: { ...centered, x: 0.6 } }], previous)).toBeNull();
    const further = { x: 0.45, y: 0.4, width: 0.12, height: 0.16 };
    expect(chooseTarget([{ id: 2, box: further }], previous)).toBeNull();
  });
  it('follows a face that never settles instead of losing it', () => {
    const tracker = new FramingTracker(0);
    const states = [];
    for (let i = 0; i <= 8; i++) {
      const box = i % 2 ? { ...centered, x: 0.75 } : { ...centered, y: 0.7 };
      states.push(tracker.update([{ id: 1, box }], i * 100, false, 0.8).state);
    }
    expect(states.slice(0, 6)).toEqual(Array(6).fill('searching'));
    expect(states[6]).not.toBe('searching');
  });
  it('uses proximity if IDs are unavailable', () => {
    expect(chooseTarget([{ box: { ...centered, x: 0.9 } }], { box: centered })).toBeNull();
    expect(chooseTarget([{ box: centered }], { box: centered })).not.toBeNull();
  });
  it('smooths jitter without overshooting', () => {
    expect(smoothBox(centered, { ...centered, x: 0.45 }).x).toBeCloseTo(0.39);
  });
  it('requires sustained alignment, invalidates stale frames, then reacquires', () => {
    const tracker = new FramingTracker(0);
    const target = { id: 1, box: centered };
    expect(tracker.update([target], 0, false, 0.8).state).toBe('searching');
    expect(tracker.update([target], 250, false, 0.8).state).toBe('good');
    expect(tracker.tick(1249).state).toBe('good');
    expect(tracker.tick(1250).state).toBe('searching');
    tracker.update([{ ...target, id: 2 }], 1300, false, 0.8);
    expect(tracker.update([{ ...target, id: 2 }], 1550, false, 0.8).state).toBe('good');
  });
});

describe('automatic zoom', () => {
  const big = analyseBox({ x: 0, y: 0, width: 1, height: 1 }, false);
  it('never reverses direction when the current zoom is above the conservative cap', () => {
    const small = analyseBox({ x: 0.45, y: 0.45, width: 0.1, height: 0.1 }, false);
    const z = new AutoZoom();
    z.update(small, 0, 4, { min: 1, max: 10 }, true, true);
    expect(z.update(small, 1200, 4, { min: 1, max: 10 }, true, true)).toBeNull();
  });
  it('requires dwell, obeys cooldown, and clamps to actual controller limits', () => {
    const z = new AutoZoom();
    expect(z.update(big, 0, 2, { min: 1, max: 4 }, true, true)).toBeNull();
    expect(z.update(big, 1199, 2, { min: 1, max: 4 }, true, true)).toBeNull();
    expect(z.update(big, 1200, 2, { min: 1, max: 4 }, true, true)).toBe(1.7);
    expect(z.update(big, 4000, 1.7, { min: 1, max: 4 }, true, true)).toBeNull();
    expect(z.update(big, 4200, 1.05, { min: 1, max: 4 }, true, true)).toBe(1);
  });
  it.each([
    [false, true],
    [true, false],
  ])('does nothing when enabled=%s idle=%s', (enabled, idle) => {
    const z = new AutoZoom();
    z.update(big, 0, 2, { min: 1, max: 4 }, enabled, idle);
    expect(z.update(big, 5000, 2, { min: 1, max: 4 }, enabled, idle)).toBeNull();
  });
});
const centredShot = { position: 'centre', size: 'flexible' } as const;
it('isolates the requested axis even for small or diagonal corrections', () => {
  expect(analyseBox({ ...centered, x: 0.43 }, false, 0.8, false, centredShot).pan).toBe(1);
  expect(analyseBox({ ...centered, x: 0.27 }, false, 0.8, false, centredShot).pan).toBe(-1);
  expect(analyseBox({ ...centered, x: 0.43, y: 0 }, false, 0.8, false, centredShot).pan).toBe(0);
});
it('stops directing movement immediately when crossing the target or losing sight', () => {
  const tracker = new FramingTracker(0);
  const sample = (x: number, t: number) =>
    tracker.update([{ id: 1, box: { ...centered, x } }], t, false, 0.8, centredShot);
  sample(0.68, 0);
  expect(sample(0.68, 300).state).toBe('right');
  expect(sample(0.24, 400).state).toBe('searching');
  expect(sample(0.24, 700).state).toBe('left');
  expect(tracker.update([], 800, false, 0.8).state).toBe('searching');
});
it('prioritises an offscreen side over tilt and respects selfie calibration', () => {
  const corner = { ...centered, x: -0.02, y: -0.05 };
  expect(analyseBox(corner, false).state).toBe('left');
  expect(analyseBox(corner, true).state).toBe('right');
  expect(analyseBox({ ...corner, x: 0.35 }, false).state).toBe('up');
});
// A cut side comes first, then a face too big to fit, a cut top or bottom, distance and centring.
it.each([
  ['left side cut, face high', { x: 0, y: 0.02, width: 0.4, height: 0.4 }, 'left'],
  ['left cut and top cut', { x: -0.05, y: 0, width: 0.4, height: 0.4 }, 'left'],
  ['right ear cut, face low', { x: 0.6, y: 0.7, width: 0.4, height: 0.3 }, 'right'],
  ['big face cut on 1 side', { x: 0, y: 0.05, width: 0.85, height: 0.85 }, 'left'],
  ['big face with both sides in', { x: 0.05, y: 0.2, width: 0.9, height: 0.6 }, 'back'],
  ['face that fits, cut on 1 side', { x: 0, y: 0.2, width: 0.5, height: 0.4 }, 'left'],
  ['big face cut on both sides', { x: 0.02, y: 0.1, width: 0.95, height: 0.7 }, 'back'],
  ['top cut, slightly off centre', { x: 0.05, y: 0, width: 0.4, height: 0.4 }, 'up'],
  ['bottom cut', { x: 0.3, y: 0.62, width: 0.4, height: 0.38 }, 'down'],
  ['nothing cut, off both ways', { x: 0.06, y: 0.05, width: 0.3, height: 0.3 }, 'left'],
  ['nothing cut, only high', { x: 0.35, y: 0.05, width: 0.3, height: 0.3 }, 'up'],
] as const)('directs %s', (_, box, state) => {
  expect(analyseBox(box, false).state).toBe(state);
});
it('never says up or down before the side is in, unless the face is mostly gone that way', () => {
  for (let x = -0.3; x <= 0.9; x += 0.03)
    for (let y = -0.3; y <= 0.9; y += 0.05) {
      const r = analyseBox({ x, y, width: 0.4, height: 0.35 }, false);
      if (Math.abs(y + 0.175 - 0.5) >= 0.37 && Math.abs(x + 0.2 - 0.5) <= 0.4)
        expect(r.state).toBe(y < 0.3 ? 'up' : 'down');
      else if (r.edges.includes('left')) expect(r.state).toBe('left');
      else if (r.edges.includes('right')) expect(r.state).toBe('right');
    }
});
it('always leads a face of any size to a good place or further away, never in circles', () => {
  for (let width = 0.21; width <= 1.3; width += 0.02)
    for (let start = -0.6; start <= 0.9; start += 0.1) {
      let x = start,
        state = '';
      for (let step = 0; step < 200; step++) {
        const box = { x, y: 0.5 - width * 0.24, width, height: width * 0.48 };
        state = analyseBox(box, false).state;
        // The phone moves towards the face, so the face moves the other way in the picture.
        if (state === 'left') x += 0.01;
        else if (state === 'right') x -= 0.01;
        else break;
      }
      expect(state).toBe(width > 0.88 ? 'back' : 'good');
    }
});
it('says up or down first when a face is mostly gone that way, and the side first otherwise', () => {
  // A tester's 2 screenshots: half a face off the right, then only hair above the bottom edge.
  expect(analyseBox({ x: 0.67, y: 0.39, width: 0.7, height: 0.33 }, false).state).toBe('right');
  for (const width of [0.4, 0.5, 0.6, 0.7]) {
    const low = { x: 0.53, y: 0.785, width, height: width * 0.47 };
    expect(analyseBox(low, false).state).toBe('down');
    expect(exitDirection(low, false)).toBe('down');
    expect(analyseBox({ ...low, y: 0.215 - low.height }, false).state).toBe('up');
  }
  // Hardly any of the face is in view sideways, so the side still comes first.
  expect(analyseBox({ x: 0.75, y: 0.785, width: 0.7, height: 0.33 }, false).state).toBe('right');
});
it('leads a face from any corner to a good place without going back and forth', () => {
  for (const width of [0.25, 0.4, 0.55, 0.7, 0.8])
    for (let startX = -0.5; startX <= 0.9; startX += 0.1)
      for (let startY = -0.2; startY <= 0.95; startY += 0.1) {
        let x = startX,
          y = startY,
          changes = 0,
          state = '';
        for (let step = 0; step < 400; step++) {
          const next = analyseBox({ x, y, width, height: width * 0.47 }, false).state;
          if (next !== state) changes++;
          state = next;
          if (state === 'left') x += 0.01;
          else if (state === 'right') x -= 0.01;
          else if (state === 'up') y += 0.01;
          else if (state === 'down') y -= 0.01;
          else break;
        }
        expect(state).toBe('good');
        // Each direction gives way once per step: mostly gone, cut, then centring.
        expect(changes).toBeLessThanOrEqual(7);
      }
});
it.each([
  [{ ...centered, x: 0.75 }, 'right'],
  [{ x: 0.03, y: 0.1, width: 0.95, height: 0.7 }, null],
  [{ x: -0.2, y: 0.02, width: 1.15, height: 0.7 }, 'left'],
  [{ ...centered, x: -0.05 }, 'left'],
  [{ ...centered, y: -0.1 }, 'up'],
  [{ ...centered, y: 0.7 }, 'down'],
  [centered, null],
  [{ x: -0.1, y: -0.1, width: 1.2, height: 1.2 }, null],
] as const)('remembers which edge a face left by: %j', (box, side) => {
  expect(exitDirection(box, false)).toBe(side);
});
it('points back to the exit after losing a face, then falls back to a sweep', () => {
  const right = { id: 1, box: { ...centered, x: 0.75 } };
  const tracker = new FramingTracker(0);
  tracker.update([right], 0, false, 0.8);
  expect(tracker.update([], 500, false, 0.8).lastSeen).toBeUndefined();
  expect(tracker.update([], 1000, false, 0.8)).toMatchObject({
    state: 'searching',
    lastSeen: 'right',
    pan: 0,
  });
  expect(tracker.tick(7999).lastSeen).toBe('right');
  expect(tracker.tick(8000).lastSeen).toBeUndefined();
  const reversed = new FramingTracker(0);
  reversed.update([right], 0, true, 0.8);
  expect(reversed.tick(1000).lastSeen).toBe('left');
});
