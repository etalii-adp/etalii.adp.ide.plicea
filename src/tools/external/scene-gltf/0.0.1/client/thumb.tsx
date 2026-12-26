/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a cube with a corner marked */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M96 6l22 10v22l-22 10-22-10V16z" />
    <path d="M74 16l22 10 22-10M96 26v22" />
    <circle cx="96" cy="26" r="3" />
  </>
);
