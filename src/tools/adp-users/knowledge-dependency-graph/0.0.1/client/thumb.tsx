/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: nodes on their
   rows, and what each depends on to its right */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="4" y="4" width="44" height="13" rx="6" />
    <rect x="4" y="25" width="44" height="13" rx="6" />
    <rect x="74" y="14" width="44" height="13" rx="6" />
    <rect x="144" y="14" width="44" height="13" rx="6" />
    <path d="M48 10c14 0 12 10 26 10M48 32c14 0 12-11 26-11M118 20h26" />
  </>
);
