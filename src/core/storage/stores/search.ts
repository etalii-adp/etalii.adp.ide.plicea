/* Searches the hierarchy of a project. */
import type { Done } from '../views/documents';
import type { Item, Writable } from '../views';

export type Live = Writable<Item>;
export interface Added extends Done {
  readonly item: Item;
}
/* what a delete answers: with its words, the name History takes it back by */
export interface Removed extends Done {
  readonly undo: string;
}
/* which items to find: of these kinds, or of every kind where none is named, and only the links where that is asked */
export interface Query {
  readonly kinds?: readonly string[];
  readonly links?: boolean;
}

/* what is held of a query: the items it found, whether it was asked since the hierarchy last changed, and whether
   somebody read it since it was last asked */
export interface Search {
  query: Query;
  items: Item[];
  fresh: boolean;
  used: boolean;
  /* the reading of the hierarchy it was last asked in, and its answer while that is on its way */
  asked: number;
  flight: Promise<void> | null;
}

export const depth = (item: Item): number => (item.parent ? depth(item.parent) + 1 : 0);
export const keyOf = (query: Query): string => JSON.stringify([query.kinds ?? [], !!query.links]);
/* true for a level and for everything under it */
export const within = (item: Item, level: Item): boolean => {
  for (let one: Item | null = item; one; one = one.parent) {
    if (one === level) {
      return true;
    }
  }
  return false;
};
