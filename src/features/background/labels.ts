import { strings } from '@/i18n';
// Sparse, zero-based COCO category order from the bundled model's labelmap.txt.
export const COCO_LABELS: readonly string[] = strings.background.objectLabels;
// D-FINE numbers the same 80 types without gaps.
export const DENSE_LABELS: readonly string[] = COCO_LABELS.filter((label) => label !== '???');
