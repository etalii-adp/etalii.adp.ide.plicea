/* the small picture of the diagram on the card of an item on a canvas, drawn in the card's own strokes: a rounded node
   at the top, its children under it, and a wrapper with the step it holds */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="70" y="3" width="52" height="11" rx="5" />
    <rect x="14" y="27" width="44" height="11" />
    <path d="M78 27h36l5 5.5-5 5.5H78l-5-5.5z" />
    <rect x="134" y="27" width="44" height="11" rx="5.5" />
    <rect x="78" y="44" width="36" height="9" />
    <path d="M96 14v6M36 20h120M36 20v7M96 20v7M156 20v7M96 38v6" />
  </>
);
