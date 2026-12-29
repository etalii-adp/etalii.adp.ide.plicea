/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: the rings of a
   compass, the most valued in the middle, and what matters less around it with an arrow to what matters more */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <ellipse cx="96" cy="21" rx="34" ry="11" />
    <ellipse cx="96" cy="21" rx="66" ry="19" />
    <rect x="82" y="16" width="28" height="10" rx="5" />
    <rect x="52" y="6" width="22" height="8" rx="4" />
    <rect x="120" y="29" width="22" height="8" rx="4" />
    <rect x="22" y="27" width="22" height="8" rx="4" />
    <path d="M74 12l12 5M83 17l3 0-1-3M120 31l-12-5M109 29l-1-3 3 0M44 29l36-6" />
  </>
);
