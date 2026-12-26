/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a unit at the top
   and the units under it, joined at right angles */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="74" y="3" width="44" height="12" rx="3" />
    <rect x="14" y="27" width="44" height="12" rx="3" />
    <rect x="74" y="27" width="44" height="12" rx="3" />
    <rect x="134" y="27" width="44" height="12" rx="3" />
    <path d="M96 15v6M36 21h120M36 21v6M96 21v6M156 21v6" />
  </>
);
