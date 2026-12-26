/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <rect x="6" y="4" width="52" height="10" rx="3" />
    <rect x="84" y="4" width="64" height="10" rx="3" />
    <rect x="40" y="22" width="56" height="10" rx="3" />
    <path d="M58 9h26M96 27c14 0 8-18 22-18M150 27l5-5 5 5-5 5z" />
    <path d="M4 38h184M30 36v4M82 36v4M134 36v4M186 36v4" opacity=".5" />
  </>
);
