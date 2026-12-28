import { strings } from '@/i18n';
// Sparse, zero-based COCO category order from the bundled model's labelmap.txt.
export const COCO_LABELS: readonly string[] = strings.background.objectLabels;
// D-FINE numbers the same 80 types without gaps.
export const DENSE_LABELS: readonly string[] = COCO_LABELS.filter((label) => label !== '???');

const rooms = strings.background.roomLabels;
/**
 * The 365-type model knows furniture and decor that COCO leaves out. Only the types that were right on
 * labelled photos are used, each with the score it needed. Keys are its class numbers.
 */
export const ROOM_LABELS: Readonly<Record<number, { label: string; min: number }>> = {
  7: { label: rooms.lamp, min: 0.65 },
  13: { label: rooms.cabinet, min: 0.65 },
  17: { label: rooms.picture, min: 0.65 },
  24: { label: rooms.flowers, min: 0.6 },
  28: { label: rooms.flag, min: 0.55 },
  29: { label: rooms.pillow, min: 0.6 },
  48: { label: rooms.stool, min: 0.7 },
  53: { label: rooms.basket, min: 0.6 },
  61: { label: rooms.carpet, min: 0.5 },
  80: { label: rooms.mirror, min: 0.6 },
  90: { label: rooms.sign, min: 0.5 },
  111: { label: rooms.fan, min: 0.7 },
  122: { label: rooms.nightstand, min: 0.5 },
  150: { label: rooms.stove, min: 0.55 },
  221: { label: rooms.washer, min: 0.55 },
};
