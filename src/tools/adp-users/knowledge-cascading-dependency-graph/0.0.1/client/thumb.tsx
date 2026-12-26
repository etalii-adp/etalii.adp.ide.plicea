/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: three boxes, each
   with the circle of its state, and what cascades from one to the next */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="4" y="4" width="40" height="34" rx="8" />
    <circle cx="24" cy="16" r="6" />
    <rect x="76" y="4" width="40" height="34" rx="8" />
    <circle cx="96" cy="16" r="6" />
    <rect x="148" y="4" width="40" height="34" rx="8" />
    <circle cx="168" cy="16" r="6" />
    <path d="M44 21h32M116 21h32" />
  </>
);
