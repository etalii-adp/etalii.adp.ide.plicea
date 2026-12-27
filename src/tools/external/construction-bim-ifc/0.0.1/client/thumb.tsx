/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a house on its
   plan, with the line of its measure */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M70 16h30v18H70zM88 16v8M88 30v4" />
    <path d="M112 20l14-12 14 12v14h-28zM122 34v-8h8v8" />
    <path d="M70 8h30M70 5v6M100 5v6" />
  </>
);
