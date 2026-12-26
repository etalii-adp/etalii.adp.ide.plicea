/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: two pages, with a
   marked line on the first */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="58" y="2" width="34" height="40" rx="2" />
    <rect x="100" y="2" width="34" height="40" rx="2" />
    <path d="M64 10h16M64 17h22M64 31h22M64 36h14M106 10h22M106 17h22M106 24h22M106 31h12" />
    <rect x="63" y="21" width="24" height="6" rx="1" />
  </>
);
