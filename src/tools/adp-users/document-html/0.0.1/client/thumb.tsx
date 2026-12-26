/* the small picture of the HTML document on the card of an item on a canvas: a page with a header, a heading and
   lines of text */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="56" y="3" width="80" height="6" rx="1.5" />
    <path d="M62 17h50" stroke-width="3" />
    <path d="M62 26h68M62 33h60" />
  </>
);
