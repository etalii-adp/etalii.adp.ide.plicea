/* Which documents of a project hold each id, and the messages that keep the items that share an id the same: what Link
   and Edit › Link › Find Potential Duplicates are made of. Every diagram says which items its documents hold and how
   it follows an update of one (src/core/platform/service/items.ts, ItemsForm); an id may be held by several documents, and an
   item whose id is held by two or more is linked.

   - The index is the project's own: what the documents of one project hold, read from their files whenever a file is
     another than when it was read, and kept in the data folder of the program (data/items/<project>.json), never in
     the project or its repository. A cache that is not there, or cannot be read, is made again from the documents.
   - When a document is written and an item that is linked took another name in it, every other document that holds
     its id is told (an ItemEvent), and the tool of each updates its own document: the writes are part of the same
     command, so one Undo takes all of them back. The same messages carry a link: the items that are linked take one
     id and one name.

   Nothing here writes a file of the project or reads a disk: the program hands it its documents and its data folder
   (StoreLinks, src/core/platform/service/store-host.ts), it answers what the files are to become, and the program writes
   them as one command. */
import type { StoreDocumentChange, StoreNode, StoreRename } from '../../../../../core/platform/service/store-host';
import type { ItemsForm, LinkableItem } from '../../../../../core/platform/service/items';
import { asShortGuid } from '../../../../../core/platform/ids';

export type Node = StoreNode;

/* what was read of the items of one document: its path, the size and moment of its file then, and its items */
export interface Indexed {
  path: string;
  seen: string;
  items: readonly LinkableItem[];
}
/* the cache as it is kept */
export interface Kept {
  version: number;
  documents: Record<string, Indexed>;
}
export const KEPT_VERSION = 2;

/* The items of a document with their ids as they are compared: an id a file held before ids were ShortGuids is read
   padded, or made from its text (asShortGuid, src/core/platform/ids.ts), so that an old id and the same id padded are
   one id. The key stays the tool's own, which it reads back in update. */
export const compared = (items: readonly LinkableItem[]): LinkableItem[] =>
  items.map(item => (item.id === undefined ? item : { ...item, id: asShortGuid(item.id) }));

/** A message to the documents that hold an id: the item took another id, another name, or both. */
export interface ItemEvent {
  readonly id: string;
  readonly newId?: string;
  readonly name?: string;
}

/** A document as it is to be written: its item, its path, the version it was read as, and its text afterwards. */
export interface DocumentChange extends StoreDocumentChange {
  readonly node: Node;
}

/** What linking changes: a document's text, or the name of a document that is linked with an item. */
export type LinkChange = DocumentChange | StoreRename;

/** The key a document is known by as an item of its own (Peter, 2026-12-15): a document is linked with items of other
    documents too, by its own id, and its name and theirs are kept the same. */
export const ITSELF = '@';

/** An item of a document, by the item whose document it is and its key there. */
export interface ItemRef {
  readonly itemId: string;
  readonly key: string;
}

/* a document as it is read now: its text, the version it was read as, and what its tool makes of it */
export interface Opened {
  node: Node;
  path: string;
  form: ItemsForm<unknown>;
  version: string;
  /* the text its file has */
  text: string;
  document: unknown;
}
