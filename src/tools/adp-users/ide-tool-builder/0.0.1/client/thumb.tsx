/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a form that is filled
   in, and beside it the block that is made of it, with the place another one fits in */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="30" y="9" width="46" height="28" rx="3" />
    <path d="M36 16h12M54 16h16M36 23h12M54 23h16M36 30h12M54 30h9M84 23h12M92 19l4 4-4 4" />
    <path d="M106 12h10a4 4 0 0 1 8 0h10v9a4 4 0 0 1 0 8v7h-28z" />
  </>
);
