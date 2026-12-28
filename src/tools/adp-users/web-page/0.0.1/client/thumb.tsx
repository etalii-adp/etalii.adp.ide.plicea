/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="4" y="2" width="184" height="8" rx="2" />
    <rect x="4" y="15" width="184" height="12" rx="2" />
    <rect x="4" y="32" width="56" height="8" rx="2" />
    <rect x="68" y="32" width="56" height="8" rx="2" />
    <rect x="132" y="32" width="56" height="8" rx="2" />
  </>
);
