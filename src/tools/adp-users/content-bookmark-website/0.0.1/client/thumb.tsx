/* the small picture of a website bookmark on the card of an item on a canvas: a browser window with a bookmark */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="62" y="5" width="68" height="34" rx="3" />
    <path d="M62 13h68M67 9h2M72 9h2M70 22h36M70 28h48M70 34h28M118 5v14l4-3 4 3V5" />
  </>
);
