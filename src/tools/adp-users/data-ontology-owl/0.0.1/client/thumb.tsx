/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a class hierarchy */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="80" y="4" width="32" height="10" rx="2" />
    <rect x="34" y="28" width="32" height="10" rx="2" />
    <rect x="126" y="28" width="32" height="10" rx="2" />
    <path d="M96 14v7H50v7M96 21h46v7" />
  </>
);
