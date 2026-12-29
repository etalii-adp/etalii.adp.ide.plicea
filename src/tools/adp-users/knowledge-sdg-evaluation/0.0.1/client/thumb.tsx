/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: the ring with its
   targets, and the passages of a document that reach it */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M14 5h30v32H14zM20 13h18M20 20h18M20 27h11" />
    <circle cx="124" cy="21" r="18" />
    <circle cx="124" cy="21" r="13" />
    <path d="M124 3v5M124 34v5M106 21h5M137 21h5M111 8l4 4M133 30l4 4M111 34l4-4M133 12l4-4" />
    <path d="M38 13c40-4 50 3 77 5M38 20c36 4 50 0 73 1M31 27c44 6 60 0 84-1" />
  </>
);
