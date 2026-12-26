/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a box in a parcel */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M70 4h52v36H70z" />
    <path d="M96 9l14 6v12l-14 6-14-6V15z" />
    <path d="M82 15l14 6 14-6M96 21v12" />
  </>
);
