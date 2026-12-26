/* the small picture of the designer on the card of an item on a canvas, drawn in the card's own strokes: an item as a
   box at the left, with its requirements as boxes to its right */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M8 6h44v34H8z" />
    <path d="M52 6h88v11H52zM52 17h88v11H52zM52 28h88v12H52z" />
    <path d="M14 13h26M60 12h60M60 23h48M60 34h66" />
  </>
);
