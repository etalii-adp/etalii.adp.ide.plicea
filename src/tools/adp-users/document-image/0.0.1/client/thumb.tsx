/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a framed picture
   of hills and a sun */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="66" y="2" width="60" height="40" rx="2" />
    <path d="M66 34l16-15 12 11 8-7 24 17" />
    <circle cx="110" cy="13" r="4" />
  </>
);
