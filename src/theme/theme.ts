// Midnight Sapphire design tokens. This is the only file allowed to contain colour literals
// (enforced by src/theme/__tests__/noHardcodedColors.test.ts).

export type ColorScheme = 'light' | 'dark';

export interface Palette {
  /** Screen background. */
  background: string;
  /** Cards and secondary buttons. */
  surface: string;
  /** Backing behind any text or icon drawn on the camera feed. Dark palette only in practice. */
  surfaceOverlay: string;
  /** Quiet separators; interactive boundaries use the stronger button border. */
  divider: string;
  textPrimary: string;
  textSecondary: string;
  /** Brand colour: record button, focus ring. Never used for text in light mode. */
  accent: string;
  good: string;
  adjust: string;
  problem: string;
  /** Primary action button (record, confirm). */
  primaryButton: { background: string; text: string; border: string };
  /** Secondary button (everything else). */
  secondaryButton: { background: string; text: string; border: string };
  /** Soft drop shadow under cards. Decorative only, never the sole boundary. */
  shadow: string;
  /** Switch knob, drawn on the accent track (on) or the off track. */
  knob: string;
}

// Dark surfaces are deliberately deeper than the reference's blue-gray cards.
// Blue actions are shared across schemes; status colors keep their own meaning.
export const darkPalette: Palette = {
  background: '#000000',
  surface: '#0A0D13',
  surfaceOverlay: 'rgba(3,6,12,0.92)',
  divider: '#303845',
  textPrimary: '#FFFFFF',
  textSecondary: '#CCD5E3',
  accent: '#72B4FF',
  good: '#34D399',
  adjust: '#FFC83D',
  problem: '#FF808B',
  primaryButton: { background: '#09265A', text: '#FFFFFF', border: '#72B4FF' },
  secondaryButton: { background: '#0A0D13', text: '#FFFFFF', border: '#65758A' },
  shadow: '#000000',
  knob: '#FFFFFF',
};

// Light mode: a faint blue page with white cards, so every control reads as a raised surface.
export const lightPalette: Palette = {
  background: '#F3F6FB',
  surface: '#FFFFFF',
  surfaceOverlay: 'rgba(3,6,12,0.92)',
  divider: '#DCE3EF',
  textPrimary: '#101D35',
  textSecondary: '#3D4D65',
  accent: '#1747C9',
  good: '#05553C',
  adjust: '#805300',
  problem: '#991B1B',
  // A deeper royal blue keeps white action labels at the app's 7:1 text target.
  primaryButton: { background: '#1747C9', text: '#FFFFFF', border: '#1747C9' },
  secondaryButton: { background: '#FFFFFF', text: '#101D35', border: '#7B879C' },
  shadow: '#0B1B3F',
  knob: '#FFFFFF',
};

// Decorative light never carries state. Interactive labels use the tested palettes.
export const sapphire = {
  ice: '#BAEBFF',
  sky: '#4CBAFF',
  blue: '#187CFF',
  cobalt: '#0648CC',
  midnight: '#02102B',
  backplate: '#07090D',
  // Glass is clear in the middle and lit along its edges: bright at the top left, softer at the
  // bottom right, with a faint glow inside and a shadow below. No gradients across the face.
  glassBody: 'rgba(140,175,255,0.08)',
  glassEdge: 'rgba(214,230,255,0.46)',
  glassLight:
    'inset 1px 1.5px 1px 0px rgba(255,255,255,0.5), inset -1px -1.5px 1px 0px rgba(255,255,255,0.2), inset 0px 0px 16px 0px rgba(160,205,255,0.14), 0px 10px 24px 0px rgba(0,0,0,0.45)',
  // Over live video. The tint alone keeps white text at 7:1 on a white picture.
  cameraGlass: 'rgba(5,9,18,0.69)',
  cameraEdge: 'rgba(255,255,255,0.5)',
  cameraLight:
    'inset 1.5px 2px 1.5px 0px rgba(255,255,255,0.75), inset -1.5px -2px 1.5px 0px rgba(255,255,255,0.35), inset 0px 0px 18px 0px rgba(255,255,255,0.16), 0px 8px 22px 0px rgba(0,0,0,0.35)',
  // Blue glass for the main action, a chosen mode and icon tiles. Light enters at the top edge and
  // gathers along the bottom, and the middle stays deep and clear behind the text.
  tint: '#1646CC',
  tintGlass: 'rgba(16,72,235,0.6)',
  tintEdge: '#7DB9FF',
  tintLight:
    'inset 1px 1.5px 1px 0px rgba(255,255,255,0.75), inset 0px 12px 16px -10px rgba(190,220,255,0.5), inset 0px -16px 22px -10px rgba(64,196,255,0.7), inset 0px 0px 26px 0px rgba(70,140,255,0.45), inset -1px -1.5px 1px 0px rgba(150,220,255,0.6), 0px 10px 28px 0px rgba(24,110,255,0.45)',
  // The same without a glow outside, for a chosen mode that sits inside other glass.
  chipLight:
    'inset 1px 1.5px 1px 0px rgba(255,255,255,0.75), inset 0px 12px 16px -10px rgba(190,220,255,0.5), inset 0px -16px 22px -10px rgba(64,196,255,0.7), inset 0px 0px 26px 0px rgba(70,140,255,0.45), inset -1px -1.5px 1px 0px rgba(150,220,255,0.6)',
  tileLight:
    'inset 0.5px 1px 1px 0px rgba(255,255,255,0.7), inset 0px -8px 10px -5px rgba(64,196,255,0.7), inset 0px 6px 8px -5px rgba(190,220,255,0.5), 0px 3px 8px 0px rgba(0,20,80,0.35)',
  orbLight:
    'inset 2px 3px 5px 0px rgba(255,255,255,0.35), inset -2px -3px 6px 0px rgba(76,186,255,0.4), inset 0px 0px 46px 0px rgba(24,124,255,0.3), 0px 18px 50px 0px rgba(0,60,200,0.35)',
  // Coloured light behind glass, so there is something to see through it.
  ambient: ['#0A3FB5', '#3A2CC0', '#0070AC'],
  ambientOpacity: 0.5,
  statusShade:
    'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.58) 74%, rgba(0,0,0,0) 100%)',
  track: '#151C28',
  disk: ['#B9F5FF', '#39CFFF', '#0066FF', '#001C50', '#000000'],
  progress: ['#70E7FF', '#119CFF', '#075BFF'],
  floor: ['#37CEFF', '#0065FF', '#00318D'],
  lightGlass: 'inset 0px 1px 0px 0px rgba(255,255,255,1), 0px 6px 18px 0px rgba(11,27,63,0.1)',
} as const;

export const palettes: Record<ColorScheme, Palette> = {
  dark: darkPalette,
  light: lightPalette,
};

/** Worst case backdrop for anything drawn on the live camera feed (a fully white frame). */
export const cameraWorstCaseBackdrop = '#FFFFFF';

export const typography = {
  // General screens use 17 pt and up. All text follows system scaling.
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' as const },
  label: { fontSize: 18, lineHeight: 25, fontWeight: '600' as const },
  status: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  // Large type is tracked slightly tighter, as on iOS, so titles read as one shape.
  heading: { fontSize: 22, lineHeight: 30, fontWeight: '600' as const, letterSpacing: -0.2 },
  title: { fontSize: 30, lineHeight: 38, fontWeight: '700' as const, letterSpacing: -0.5 },
  caption: { fontSize: 17, lineHeight: 22, fontWeight: '400' as const },
  timer: { fontSize: 22, lineHeight: 30, fontWeight: '700' as const },
} as const;

// Smaller navigation type is independent of the control's 72 pt hit area.
export const captureType = {
  navigation: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  secondary: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  action: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  score: { fontSize: 36, fontWeight: '700', letterSpacing: -0.6 },
} as const;

export const MIN_FONT_SIZE = captureType.navigation.fontSize;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const layout = {
  /** Minimum touch target, in points. */
  minTouchTarget: 72,
  recordButtonSize: 104,
  cornerRadius: 22,
  focusRingWidth: 4,
  buttonBorderWidth: 1,
  iconSize: 28,
} as const;

export type Status = 'good' | 'adjust' | 'problem';

export type HapticPattern = 'none' | 'single' | 'double';

export interface StatusVisual {
  colorToken: 'good' | 'adjust' | 'problem';
  /** RN has no double border, so `double` is drawn as two nested solid borders. */
  borderStyle: 'solid' | 'dashed' | 'double';
  borderWidth: number;
  icon: string;
  haptic: HapticPattern;
}

// Colour is never the only signal: each status also differs by border style, icon and haptic.
export const statusVisuals: Record<Status, StatusVisual> = {
  good: { colorToken: 'good', borderStyle: 'solid', borderWidth: 10, icon: '✓', haptic: 'single' },
  adjust: {
    colorToken: 'adjust',
    borderStyle: 'dashed',
    borderWidth: 6,
    icon: '↔',
    haptic: 'none',
  },
  problem: {
    colorToken: 'problem',
    borderStyle: 'double',
    borderWidth: 6,
    icon: '!',
    haptic: 'double',
  },
};

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
  typography: typeof typography;
  spacing: typeof spacing;
  layout: typeof layout;
}

export function getTheme(scheme: ColorScheme): Theme {
  return { scheme, colors: palettes[scheme], typography, spacing, layout };
}
