/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="8" y="2" width="46" height="14" rx="3" />
    <rect x="134" y="2" width="46" height="14" rx="3" />
    <rect x="70" y="24" width="46" height="14" rx="3" />
    <path d="M54 9h80M40 16l40 8M150 16l-40 8" />
  </>
);
