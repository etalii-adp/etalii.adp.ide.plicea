/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="10" y="14" width="40" height="13" rx="6" />
    <rect x="76" y="2" width="40" height="13" rx="6" />
    <rect x="76" y="27" width="40" height="13" rx="6" />
    <rect x="142" y="14" width="40" height="13" rx="6" />
    <path d="M40 14c8-8 20-8 36-6M76 34c-16 2-28 0-36-7M116 8c16-2 28 0 36 6M152 27c-8 8-20 8-36 6" />
  </>
);
