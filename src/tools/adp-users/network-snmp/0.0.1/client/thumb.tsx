/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a switch with its
   ports, two of which are lit, and a line of traffic beside it */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="42" y="12" width="62" height="20" rx="3" />
    <path d="M49 18h5v6h-5zM59 18h5v6h-5zM69 18h5v6h-5zM79 18h5v6h-5zM89 18h5v6h-5z" />
    <path d="M51 28h1M71 28h1M114 26l8-6 7 4 8-12 8 9 8-3" />
  </>
);
