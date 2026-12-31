/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: the main path from
   step to step, a door it passed that stayed shut, and one that opened */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="4" y="13" width="36" height="16" rx="4" />
    <rect x="78" y="13" width="36" height="16" rx="4" />
    <rect x="152" y="13" width="36" height="16" rx="4" />
    <path d="M40 21h38M114 21h38M144 17l8 4-8 4" />
    <path d="M40 21c14 0 10-13 22-13M58 3h8v10h-8z" />
    <path d="M114 21c14 0 10 14 22 14h14" />
  </>
);
