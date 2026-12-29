/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: the wheel with its
   spokes, how the values are set on them, and two parties beside it, one of them pulling */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <circle cx="96" cy="21" r="18" />
    <path d="M96 3v36M80 12l32 18M80 30l32-18" />
    <path d="M96 9l12 6-3 10-9 9-10-7 2-10z" />
    <circle cx="24" cy="21" r="8" />
    <path d="M32 21l7-4 6 8 6-8 6 8 6-8 6 8 9-4" />
    <circle cx="168" cy="21" r="8" />
    <path d="M160 21h-46" />
  </>
);
