/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: two bars at the
   left and two at the right, and the bands between them */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="20" y="4" width="6" height="18" />
    <rect x="20" y="28" width="6" height="12" />
    <rect x="166" y="4" width="6" height="12" />
    <rect x="166" y="22" width="6" height="18" />
    <path d="M26 9C96 9 96 10 166 10M26 18C96 18 96 31 166 31M26 34C96 34 96 26 166 26" />
  </>
);
