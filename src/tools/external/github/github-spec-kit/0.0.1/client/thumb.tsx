/* the small picture of a Spec Kit item on the card of an item on a canvas: three cards, each with a bar of progress */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M60 6h72v8H60zM60 20h72v8H60zM60 34h72v8H60z" fill="none" />
    <path d="M64 10h40M64 24h56M64 38h24" />
  </>
);
