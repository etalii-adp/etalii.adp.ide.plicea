/* What differs between two readings of one level, as the changes the solution store is told of: the elements that are
   new or read differently, the ids that are gone, and the order when that changed. Nothing here reads a disk. */
import type { Found, Level } from './level';

export interface LevelChanges {
  /* elements that are new or changed, each as a whole */
  upserted: Found[];
  /* the ids of elements that are gone. A file that was entered is gone under the id made from its path and is new
     under the id it was given */
  removed: string[];
  /* the ids of the level's elements in their order, when the order is another */
  order?: string[];
  /* the files beside the elements, when they are others */
  files?: string[];
}

const same = (a: Found, b: Found): boolean =>
  a.name === b.name &&
  a.kind === b.kind &&
  a.icon === b.icon &&
  a.disk === b.disk &&
  a.folder === b.folder &&
  a.entered === b.entered;
const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((one, at) => one === b[at]);

/* the changes from one reading to the next; nothing in it when the two are the same */
export function changesOf(before: Level, after: Level): LevelChanges {
  const was = new Map(before.items.map(item => [item.id, item]));
  const now = new Set(after.items.map(item => item.id));
  const changes: LevelChanges = {
    upserted: after.items.filter(item => {
      const old = was.get(item.id);
      return !old || !same(old, item);
    }),
    removed: before.items.filter(item => !now.has(item.id)).map(item => item.id),
  };
  const order = after.items.map(item => item.id);
  if (
    !sameList(
      before.items.map(item => item.id),
      order,
    )
  ) {
    changes.order = order;
  }
  if (!sameList(before.files, after.files)) {
    changes.files = [...after.files];
  }
  return changes;
}
export const unchanged = (changes: LevelChanges): boolean =>
  !changes.upserted.length && !changes.removed.length && !changes.order && !changes.files;
