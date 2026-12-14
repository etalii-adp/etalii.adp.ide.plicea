/* What a diagram provides so that its items can be linked with items of other documents (Link, and Edit › Link › Find
   Potential Duplicates): the items its document holds, each with its id, its name and the path of names above it, and
   what it does when an item it holds was updated elsewhere. In the items/ folder of its service folder
   (src/tools/<set>/<tool>/service/items/items.ts), named in its service/service.ts as items, and gathered by the name of
   its kind into tools-items.generated.ts. The program keeps which documents of a project hold each id
   (src/core/service/workspace/items.ts) and tells every document that holds an id when the item was updated in one of
   them; the tool then updates its own document. Nothing here reads a disk. */

/** An item a document holds, as Link lists it. */
export interface LinkableItem {
  /* what the item is known by in its document: its id, or, where it has none yet, a key that starts with @ and says
     where it is, which the tool reads back in update (a mind map node without an id is @ and its path, as r.0.2) */
  readonly key: string;
  /* its id, where it has one */
  readonly id?: string;
  readonly name: string;
  /* the names of the items above it in its document, from the top down; empty for an item at the top */
  readonly path: readonly string[];
  /* what it is, in a word a person reads, as Variable or Loop, where a document holds more than one sort */
  readonly what?: string;
}

/** What happened to an item elsewhere, which a document that holds it follows: it took another id (newId), with every
    reference to it in the document, or another name. */
export interface ItemUpdate {
  /* the item, by its key (LinkableItem.key) */
  readonly key: string;
  readonly newId?: string;
  readonly name?: string;
}

export interface ItemsForm<D = unknown> {
  /* a document from the text of its file, and the text of its file from a document: the tool's own, as its agent form
     reads and writes it */
  readonly read: (text: string) => D;
  readonly write: (document: D) => string;
  /* the items of a document that can be linked, in the order a person reads them */
  items(document: D): readonly LinkableItem[];
  /* the document with an item updated, and every reference to its id in it, where it holds the item; undefined where it
     holds none with that key. The document given is not changed. */
  update(document: D, update: ItemUpdate): D | undefined;
  /* whether an item of it can have this id: what its file allows */
  accepts(id: string): boolean;
}

/* A key that says where an item without an id is, and the place it says: what a tool makes of the place it gives. */
export const PLACED = '@';
export const placedKey = (place: string): string => `${PLACED}${place}`;
export const placeOfKey = (key: string): string | undefined => (key.startsWith(PLACED) ? key.slice(1) : undefined);

/* the ids Link gives an item that has none: ten characters of 0-9 and a-z, which every diagram's file allows */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
export const LINK_ID_LENGTH = 10;
export const newLinkId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(LINK_ID_LENGTH))].map(byte => DIGITS[byte % DIGITS.length]).join('');
