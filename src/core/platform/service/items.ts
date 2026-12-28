/* What a diagram provides so that its items can be linked with items of other documents (Link, and Edit › Link › Find
   Potential Duplicates): the items its document holds, each with its id, its name and the path of names above it, and
   what it does when an item it holds was updated elsewhere. In the items/ folder of its service folder
   (src/tools/<set>/<tool>/service/items/items.ts), named in its service/service.ts as items, and found by the name of
   its kind in the sets (items). The program keeps which documents of a project hold each id
   (src/core/service/workspace/agent/items.ts) and tells every document that holds an id when the item was updated in one of
   them; the tool then updates its own document. Nothing here reads a disk. */
import { asText } from '../texts/as-text';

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
  /* was: the text the file has, which a file that says itself what its item is keeps that of */
  readonly write: (document: D, was?: string) => string;
  /* the items of a document that can be linked, in the order a person reads them */
  items: (document: D) => readonly LinkableItem[];
  /* the document with an item updated, and every reference to its id in it, where it holds the item; undefined where it
     holds none with that key. The document given is not changed. */
  update: (document: D, update: ItemUpdate) => D | undefined;
  /* whether an item of it can have this id: what its file allows */
  accepts: (id: string) => boolean;
}

/* A key that says where an item without an id is, and the place it says: what a tool makes of the place it gives. */
export const PLACED = '@';
export const placedKey = (place: string): string => `${PLACED}${place}`;
export const placeOfKey = (key: string): string | undefined => (key.startsWith(PLACED) ? key.slice(1) : undefined);

/** A list of a document whose entries are linked by their name alone, as the components of a Wardley map: where in the
    document it is, the letter of its places (c.0 for the first entry where it has no id), and the member that is its
    name. Nothing else in such a document names an entry by its id. */
export interface NamedList {
  readonly list: string;
  readonly sort: string;
  readonly name: string;
  readonly what?: string;
}
type Entry = { id?: string } & Record<string, unknown>;

/** The key of an entry of a list: its id, or its place where it has none. */
export const keyOfListed = (sort: string, entry: { id?: string } | undefined, at: number): string =>
  entry?.id ?? placedKey(`${sort}.${at}`);

/** The items form of a document whose items are entries of lists linked by name alone (NamedList), with its own way
    to read and write its file and the ids it accepts. */
export function namedLists<D extends object>(
  lists: readonly NamedList[],
  file: Pick<ItemsForm<D>, 'read' | 'write' | 'accepts'>,
): ItemsForm<D> {
  const entries = (doc: D, list: NamedList): Entry[] => {
    const value = (doc as Record<string, unknown>)[list.list];
    return Array.isArray(value) ? (value as Entry[]) : [];
  };
  return {
    ...file,
    items: doc =>
      lists.flatMap(list =>
        entries(doc, list).map((entry, at): LinkableItem => ({
          key: keyOfListed(list.sort, entry, at),
          ...(entry.id ? { id: entry.id } : {}),
          name: asText(entry[list.name]),
          path: [],
          ...(list.what ? { what: list.what } : {}),
        })),
      ),
    update: (doc, update) => {
      const copy = structuredClone(doc);
      const place = placeOfKey(update.key);
      for (const list of lists) {
        const all = entries(copy, list);
        const at = place
          ? place.startsWith(`${list.sort}.`) && !all[Number(place.slice(list.sort.length + 1))]?.id
            ? Number(place.slice(list.sort.length + 1))
            : -1
          : all.findIndex(entry => entry.id === update.key);
        const found = all[at];
        if (!found) {
          continue;
        }
        if (update.newId) {
          found.id = update.newId;
        }
        if (update.name !== undefined) {
          found[list.name] = update.name;
        }
        return copy;
      }
      return undefined;
    },
  };
}

/** How a document that is plain JSON is read and written, as its editor writes it. */
export const JSON_FILE = {
  // oxlint-disable-next-line typescript/no-explicit-any -- JSON.parse gives any; the ItemsForm<D> this is spread into names the document's type
  read: (text: string): any => JSON.parse(text),
  write: (document: unknown): string => JSON.stringify(document, null, 2) + '\n',
};
