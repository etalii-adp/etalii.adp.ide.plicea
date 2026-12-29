/* The canvas of a level, an area or a group, as a shared document (Collaborate on an area or a group, Peter 2026-12-07): where
   each card is, the arrows between the cards, and the notes on it, each an object of its own, so that two people who
   move two cards at once move two objects. A card is known by the id of its item, an arrow by the two it joins and a
   note by its own id. These are the types the storage and the page know a shared canvas by; how one is shared is
   collaborate's (src/tools/base/collaborate/0.0.1/service/canvas.ts). Nothing here reads a disk, draws, or knows a network. */
import type { Shared } from '../../platform/service/sharing';

/* a canvas as a page holds it: the place of each card that shows, the arrows, and the notes */
export interface CanvasDocument {
  places: Array<{ item: string; x: number; y: number }>;
  flows: Array<[from: string, to: string]>;
  notes: CanvasNote[];
}
/* a note of an item (of) shows that item in the place of its card: its text is the item's file, which is shared as a
   document of its own, and text is empty */
export interface CanvasNote {
  id: string;
  of?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  colour: string;
  text: string;
  author: string;
  addedAt: string;
}

/* the objects of a shared canvas: the place of a card (p), an arrow (f) and a note (n) */
export type CanvasObject =
  | { id: string; t: 'p'; x: number; y: number }
  | { id: string; t: 'f'; from: string; to: string }
  | ({ t: 'n' } & CanvasNote);
export type CanvasShared = Shared<CanvasObject>;
