import { strings } from '@/i18n';
export const positions = ['free', 'left', 'centre', 'right'] as const;
export const sizes = ['flexible', 'close', 'wide'] as const;
export type Composition = {
  position: (typeof positions)[number];
  size: (typeof sizes)[number];
};
export const defaultShot: Composition = { position: 'free', size: 'flexible' };
export const positionNames = strings.shot.positions;
export const sizeNames = strings.shot.sizes;
export const describeShot = (shot: Composition) =>
  `${positionNames[shot.position]}, ${sizeNames[shot.size].toLowerCase()}`;

// Interpret supported English composition cues locally. Never store the transcript.
export function suggestShot(input: string): Composition | null {
  const text = input
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();
  if (/\b(no|not|don t|avoid|without|instead|either|or)\b/.test(text)) return null;
  const reset = /\b(reset|default|anywhere)\b/.test(text);
  const room =
    /\b(?:room|space|text|title|captions?|slides?|graphics?|background|whiteboard|presentation) (?:on |to )?(?:my |the )?(left|right)\b/g;
  const sides = new Set<Composition['position']>();
  const rest = text.replace(room, (_, side) => {
    sides.add(side === 'left' ? 'right' : 'left');
    return ' ';
  });
  if (/\bleft\b/.test(rest)) sides.add('left');
  if (/\bright\b/.test(rest)) sides.add('right');
  if (/\b(center(?:ed)?|centre(?:d)?|middle)\b/.test(rest)) sides.add('centre');
  const close = /\b(close(?: ?up)?|tight|zoom in|head ?shot)\b/.test(text);
  const wide =
    /\b(wide|wider|zoom out|more background|show (?:the |my )?(?:room|background|surroundings))\b/.test(
      text,
    );
  if (sides.size > 1 || (wide && close) || (reset && sides.size)) return null;
  if (!reset && !sides.size && !wide && !close) return null;
  return { position: [...sides][0] ?? 'free', size: close ? 'close' : wide ? 'wide' : 'flexible' };
}
