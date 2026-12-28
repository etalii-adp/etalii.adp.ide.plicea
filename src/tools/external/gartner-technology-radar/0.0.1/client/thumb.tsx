/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M6 38c20 0 22-34 34-34s14 28 38 28 36-12 108-13" />
    <path d="M4 40h184" opacity=".5" />
  </>
);
