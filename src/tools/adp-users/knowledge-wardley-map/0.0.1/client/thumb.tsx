/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M6 2v37h182" opacity=".5" />
    <path d="M60 7l36 12 28 10 44 6M96 19l50-6" />
    <circle cx="60" cy="7" r="3" />
    <circle cx="96" cy="19" r="3" />
    <circle cx="124" cy="29" r="3" />
    <circle cx="168" cy="35" r="3" />
    <circle cx="146" cy="13" r="3" />
  </>
);
