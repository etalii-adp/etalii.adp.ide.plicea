/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M8 3h70l5 5-5 5H8zM46 17h104l5 5-5 5H46zM96 31h80l5 5-5 5H96z" />
    <path d="M36 3v10M62 3v10M88 17v10M120 17v10" opacity=".6" />
  </>
);
