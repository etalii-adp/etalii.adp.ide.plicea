/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a cube on a ground plane */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M96 4l20 9v18l-20 9-20-9V13z" />
    <path d="M76 13l20 9 20-9M96 22v18" />
    <path d="M62 35h12M118 35h12" />
  </>
);
