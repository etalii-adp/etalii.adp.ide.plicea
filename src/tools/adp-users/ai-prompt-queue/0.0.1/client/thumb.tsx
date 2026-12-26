/* the small picture of the prompt queue on the card of an item on a canvas: rows with a status at their start, each
   with a line under it */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <circle cx="64" cy="10" r="3" />
    <path d="M72 10h58M60 18h72" />
    <circle cx="64" cy="26" r="3" />
    <path d="M72 26h50M60 34h72" />
  </>
);
