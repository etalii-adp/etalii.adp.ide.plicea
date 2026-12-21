/* What a tool provides whose document holds items of their own: the items under an item of its kind are kept inside
   that item's document and in no file of their own (an ontology model holds its entity types). In the inside/ folder
   of its folder (src/tools/<set>/<tool>/service/inside/inside.ts), named in its service/service.ts as inside, and
   found by the type of its kind in the sets (insides). The storage, the backends and the example data ask the form of an item's kind, and name no tool. */
import type { Item, Writable } from '../../storage/views';

/* an item its document holds, as the file of the document names it */
export interface HeldItem {
  readonly id: string;
  readonly name: string;
  /* it is defined somewhere else, and only referred to here */
  readonly external: boolean;
}

export interface InsideForm<D = unknown> {
  /* the kind of the items it holds, by its name */
  readonly holds: string;
  /* the items the file of a document names, in its order */
  heldIn: (file: unknown) => readonly HeldItem[];
  /* the document as its file keeps it, which names the items it holds as well (nameOf gives an item's name), and
     the document its tool reads from that */
  kept: (document: D, nameOf: (id: string) => string) => unknown;
  read: (file: unknown) => D;
  /* the document with a new item inside it, among the items it holds already (fresh: added since the project was
     read), and the document without an item and what it said of it */
  added: (document: D, id: string, siblings: ReadonlyArray<{ id: string; fresh: boolean }>) => D;
  removed: (document: D, id: string) => D;
  /* What the document says of itself and of the items it holds is put on those items, as the hierarchy of the pages
     shows them; null where nothing was written of it yet. itemOf finds any item of the project. */
  shown: (document: D | null, holder: Writable<Item>, itemOf: (id: string) => Item | undefined) => void;
}
