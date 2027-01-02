/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: three columns with
   the items in them */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M34 7h34M80 7h34M126 7h34" />
    <rect x="34" y="12" width="34" height="8" rx="2" />
    <rect x="34" y="23" width="34" height="8" rx="2" />
    <rect x="80" y="12" width="34" height="8" rx="2" />
    <rect x="126" y="12" width="34" height="8" rx="2" />
    <rect x="126" y="23" width="34" height="8" rx="2" />
  </>
);
