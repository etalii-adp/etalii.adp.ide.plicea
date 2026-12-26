/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a curve with its
   two handles, a circle and a square */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M62 34C72 6 92 6 102 28M62 34L70 12M102 28L94 8" />
    <circle cx="124" cy="14" r="8" />
    <rect x="114" y="28" width="16" height="10" rx="2" />
  </>
);
