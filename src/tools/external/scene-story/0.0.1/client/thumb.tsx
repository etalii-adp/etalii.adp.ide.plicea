import type { VNode } from 'preact';

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: three frames of a
   storyline, the middle one with what plays */
export const Thumb = (): VNode => (
  <>
    <path d="M62 8h20v20H62zM86 4h20v28H86zM110 8h20v20h-20z" />
    <path d="M92 12l9 6-9 6z" />
    <path d="M62 39h68" />
  </>
);
