/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M4 10h184v29H4zM4 19h184M4 29h184M70 10v29M118 10v29M152 10v29" />
    <path d="M4 3h30M40 3h22" />
  </>
);
