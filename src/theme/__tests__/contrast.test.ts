import {
  cameraWorstCaseBackdrop,
  compositeOver,
  contrastRatio,
  darkPalette,
  sapphire,
  lightPalette,
  parseColor,
  type Palette,
} from '@/theme';

const TEXT_MIN = 7;
const NON_TEXT_MIN = 3;

type TextToken = 'textPrimary' | 'textSecondary';
type NonTextToken = 'accent' | 'good' | 'adjust' | 'problem';

const TEXT_TOKENS: TextToken[] = ['textPrimary', 'textSecondary'];
const NON_TEXT_TOKENS: NonTextToken[] = ['accent', 'good', 'adjust', 'problem'];

function backgroundsFor(palette: Palette, includeCameraOverlay: boolean) {
  const backgrounds: { name: string; color: string | ReturnType<typeof compositeOver> }[] = [
    { name: 'background', color: palette.background },
    { name: 'surface', color: palette.surface },
  ];
  if (includeCameraOverlay) {
    backgrounds.push({
      name: 'surfaceOverlay over white camera frame',
      color: compositeOver(palette.surfaceOverlay, cameraWorstCaseBackdrop),
    });
  }
  return backgrounds;
}

const cases: { scheme: string; palette: Palette; cameraOverlay: boolean }[] = [
  // Camera screen is always dark, so only the dark palette is ever drawn over the camera feed.
  { scheme: 'dark', palette: darkPalette, cameraOverlay: true },
  { scheme: 'light', palette: lightPalette, cameraOverlay: false },
];

describe('contrast math', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('parses hex and rgba', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor('rgba(0,0,0,0.6)')).toEqual({ r: 0, g: 0, b: 0, a: 0.6 });
  });

  it('composites alpha over a backdrop', () => {
    expect(compositeOver('rgba(0,0,0,0.5)', '#FFFFFF')).toEqual({ r: 128, g: 128, b: 128, a: 1 });
  });
});

describe.each(cases)('$scheme palette', ({ palette, cameraOverlay }) => {
  const backgrounds = backgroundsFor(palette, cameraOverlay);

  for (const token of TEXT_TOKENS) {
    for (const bg of backgrounds) {
      it(`${token} on ${bg.name} is at least ${TEXT_MIN}:1`, () => {
        expect(contrastRatio(palette[token], bg.color)).toBeGreaterThanOrEqual(TEXT_MIN);
      });
    }
  }

  for (const token of NON_TEXT_TOKENS) {
    for (const bg of backgrounds) {
      it(`${token} (icon/border) on ${bg.name} is at least ${NON_TEXT_MIN}:1`, () => {
        expect(contrastRatio(palette[token], bg.color)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
      });
    }
  }

  for (const kind of ['primaryButton', 'secondaryButton'] as const) {
    it(`${kind} label is at least ${TEXT_MIN}:1 on its fill`, () => {
      const b = palette[kind];
      expect(contrastRatio(b.text, b.background)).toBeGreaterThanOrEqual(TEXT_MIN);
    });

    for (const bg of backgrounds) {
      it(`${kind} border on ${bg.name} is at least ${NON_TEXT_MIN}:1`, () => {
        expect(contrastRatio(palette[kind].border, bg.color)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
      });
    }
  }
});

it.each([
  [sapphire.charcoal, darkPalette.textPrimary],
  [sapphire.charcoal, darkPalette.textSecondary],
  [sapphire.play, darkPalette.textPrimary],
  [sapphire.glass, darkPalette.textPrimary],
  [sapphire.glass, darkPalette.textSecondary],
  [sapphire.selected, darkPalette.textPrimary],
  [sapphire.primary, darkPalette.textPrimary],
  [sapphire.light, lightPalette.textPrimary],
  [sapphire.light, lightPalette.textSecondary],
])('keeps %s readable at each colour stop', (gradient, foreground) => {
  const stops = gradient.match(/#[a-f0-9]{6}/gi)!;
  expect(stops.length).toBeGreaterThan(1);
  for (const colour of stops)
    expect(contrastRatio(foreground, colour)).toBeGreaterThanOrEqual(TEXT_MIN);
});

it('keeps opaque camera controls legible over black and white preview extremes', () => {
  for (const frame of [darkPalette.background, cameraWorstCaseBackdrop]) {
    const surface = compositeOver(sapphire.backplate, frame);
    expect(contrastRatio(darkPalette.textPrimary, surface)).toBeGreaterThanOrEqual(TEXT_MIN);
    expect(contrastRatio(darkPalette.secondaryButton.border, surface)).toBeGreaterThanOrEqual(
      NON_TEXT_MIN,
    );
    expect(contrastRatio(sapphire.edge, surface)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  }
});

it.each([sapphire.glassTint, sapphire.smoke])(
  'keeps camera glass %s legible over black and white preview extremes',
  (tint) => {
    for (const frame of [darkPalette.background, cameraWorstCaseBackdrop]) {
      const { r, g, b } = compositeOver(tint, frame);
      const surface = `rgba(${r},${g},${b},1)`;
      expect(contrastRatio(darkPalette.textPrimary, surface)).toBeGreaterThanOrEqual(TEXT_MIN);
      const rim = compositeOver(sapphire.glassRim, surface);
      expect(contrastRatio(rim, surface)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
      if (tint !== sapphire.smoke) continue;
      // The brightest line of the sheen, drawn only over smoke.
      const top = compositeOver(sapphire.sheen.match(/rgba\([^)]+\)/)![0], surface);
      expect(contrastRatio(darkPalette.textPrimary, top)).toBeGreaterThanOrEqual(TEXT_MIN);
    }
  },
);

it('separates the lit arc from its track and active controls from their edges', () => {
  for (const color of sapphire.progress)
    expect(contrastRatio(color, sapphire.track)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  for (const gradient of [sapphire.selected, sapphire.play, sapphire.charcoal]) {
    const border =
      gradient === sapphire.charcoal ? darkPalette.secondaryButton.border : sapphire.edge;
    for (const color of gradient.match(/#[a-f0-9]{6}/gi)!)
      expect(contrastRatio(color, border)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  }
});
