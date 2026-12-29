/* The base maps that are read, by the item whose map names them: the page reads one once, and what it shows beside the
   map, as the properties of a route, works with the same. */
import type { Base } from '../model/base';

const held = new Map<string, Base>();
export const baseOfItem = (item: string): Base | undefined => held.get(item);
export function keepBase(item: string, base: Base | undefined): void {
  if (base) {
    held.set(item, base);
  } else {
    held.delete(item);
  }
}
