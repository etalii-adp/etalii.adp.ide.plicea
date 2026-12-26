/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="74" y="13" width="44" height="16" rx="8" />
    <path d="M118 21c20 0 14-14 34-14h30M118 21c20 0 14 14 34 14h30M74 21c-20 0-14-14-34-14H10M74 21c-20 0-14 14-34 14H10" />
  </>
);
