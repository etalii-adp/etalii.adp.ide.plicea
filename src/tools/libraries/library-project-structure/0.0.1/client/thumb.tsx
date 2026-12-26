/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: an interface over
   two classes of UML, joined by arrows */
import type { VNode } from 'preact';

export const StructureThumb = (): VNode => (
  <>
    <rect x="72" y="3" width="52" height="17" />
    <path d="M72 9h52" />
    <rect x="20" y="27" width="52" height="17" />
    <path d="M20 33h52" />
    <rect x="124" y="27" width="52" height="17" />
    <path d="M124 33h52" />
    <path d="M46 27c0-12 12-15 26-15M150 27c0-12-12-15-26-15" />
  </>
);
