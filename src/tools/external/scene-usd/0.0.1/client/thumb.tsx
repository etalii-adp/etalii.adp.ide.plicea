/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a cube on a ground plane */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M96 8l20 9v20l-20 9-20-9V17z" />
    <path d="M76 17l20 9 20-9M96 26v20" />
    <path d="M62 40h12M118 40h12" />
  </>
);
