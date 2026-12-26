/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: a page with a
   chart of columns and the rows of a table */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="70" y="5" width="52" height="34" rx="2" />
    <path d="M77 22V16M83 22V11M89 22V14M75 22H92M99 12H116M99 17H116M99 22H116M76 29H116M76 34H116" />
  </>
);
