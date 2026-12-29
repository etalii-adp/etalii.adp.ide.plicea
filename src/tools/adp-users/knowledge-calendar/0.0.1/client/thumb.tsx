/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: the days of a few
   weeks, with two entries beside each other and one that lasts over days */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M30 4h132v34H30zM30 12h132M56 4v34M82 4v34M108 4v34M134 4v34" />
    <path d="M60 18h70M34 25h16M34 31h10M112 25h16M138 25h18M138 31h12" />
  </>
);
