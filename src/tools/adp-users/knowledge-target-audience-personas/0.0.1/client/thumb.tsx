/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: two personas, and
   the opinion each has on the topic between them */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="72" y="12" width="48" height="18" rx="5" />
    <circle cx="24" cy="14" r="5" />
    <path d="M15 31c0-7 4-10 9-10s9 3 9 10" />
    <circle cx="168" cy="14" r="5" />
    <path d="M159 31c0-7 4-10 9-10s9 3 9 10" />
    <path d="M38 21h8M58 21h14M120 21h14M146 21h8" />
    <circle cx="52" cy="21" r="5" />
    <circle cx="140" cy="21" r="5" />
  </>
);
