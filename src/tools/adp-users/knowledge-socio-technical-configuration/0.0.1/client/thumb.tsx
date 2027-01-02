/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: two wheels, each
   with its rings and segments, and the bridge of what they share between them */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <circle cx="52" cy="21" r="17" />
    <circle cx="52" cy="21" r="9" />
    <circle cx="52" cy="21" r="3" />
    <path d="M52 4v8M52 30v8M35 21h8M61 21h8" />
    <circle cx="140" cy="21" r="17" />
    <circle cx="140" cy="21" r="9" />
    <circle cx="140" cy="21" r="3" />
    <path d="M140 4v8M140 30v8M123 21h8M149 21h8" />
    <path d="M69 21h54" />
  </>
);
