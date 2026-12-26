/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes: cells one under
   the other, each with its prompt, and a bar chart as the output of the second */
import type { VNode } from 'preact';

export const Thumb = (): VNode => (
  <>
    <path d="M60 6h6M72 4h58v8H72zM60 18h6M72 16h58v8H72zM78 38v-8M86 38v-4M94 38v-10M102 38v-6" />
  </>
);
