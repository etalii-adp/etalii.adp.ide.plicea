/* The bar between two parts of a tool window, which is dragged to give one of them more room: between parts that are
   side by side, or, as a row, between one part and the part under it. */
import type { VNode } from 'preact';

export const Sash = ({ id, row, grab }: { id: string; row?: boolean; grab: (event: PointerEvent) => void }): VNode => (
  <div class={'sash' + (row ? ' row' : '')} id={id} onPointerDown={grab}></div>
);
