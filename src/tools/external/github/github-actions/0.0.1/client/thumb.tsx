/* the small picture of a workflow on the card of an item on a canvas, drawn in the card's own strokes: what starts it,
   two jobs at the same time, and one that waits for both */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="10" y="18" width="40" height="20" rx="3" />
    <rect x="76" y="4" width="40" height="21" rx="3" />
    <rect x="76" y="32" width="40" height="21" rx="3" />
    <rect x="142" y="18" width="40" height="20" rx="3" />
    <path d="M50 28c13 0 13-14 26-14M50 28c13 0 13 14 26 14M116 14c13 0 13 14 26 14M116 42c13 0 13-14 26-14" />
    <path d="M82 11h20M82 17h26M82 39h20M82 45h26M148 25h20M148 31h26M16 25h20M16 31h14" />
  </>
);
