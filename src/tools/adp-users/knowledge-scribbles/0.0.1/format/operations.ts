import type { ScribblesDocument, ScribblesEnd, ScribblesObject } from '../document';
import { amongOf, stacked } from './geometry';
import { changed, settled } from './operations/looks-and-lines';
import { newObjectId, orderOf } from './operations/shapes';
import { frameOf, moved } from './geometry/touched';
import { nth, present } from '../../../../../core/platform/present';
import { remove } from './operations/move-and-erase';

/* ---- copying (research R15) ------------------------------------------------------------------------------------ */

/* How objects are written as the lines a file holds, and read from such lines as a file's are, where an end of a
   line that names a shape that is not among them is loose, and lines that are no objects are nothing. The form of a
   project on disk has both (disk/scribbles.ts); what works on a drawing is handed them, and knows no file. */
export interface AsLines {
  lines: (objects: readonly ScribblesObject[]) => string[];
  objects: (lines: readonly string[]) => readonly ScribblesObject[] | undefined;
}
/* What is copied: the lines of the named objects as the file holds them, in the order the document has them in. A
   connection line is copied with its ends where they are now, so an end whose shape is not copied with it is loose
   there. */
export const copied = (doc: ScribblesDocument, ids: readonly string[], as: AsLines): string[] => {
  const named = new Set(ids);
  const among = amongOf(doc.objects);
  return as.lines(
    doc.objects
      .filter(object => named.has(object.id))
      .map(object => (object.type === 'line' ? settled(object, among) : object)),
  );
};

/* how far a paste puts its copies right of and under what they are copies of, a step */
export const PASTE_STEP = 16;
/* what a paste made: the drawing with the copies, and their ids, in the order of what was copied */
export interface Pasted {
  doc: ScribblesDocument;
  ids: string[];
}
/* What was copied is pasted (FR-042): its lines are read as the reader reads a file, every object of them gets an id
   no object of the document has and lies over everything, in the order they had among themselves, and a line stays
   attached to a shape that was copied with it. The copies are so many steps of sixteen units right of and under what
   they are copies of, or with their middle at a place where one is given, as for another document. Lines that are
   not what a file holds paste nothing. */
export function paste(
  doc: ScribblesDocument,
  lines: readonly string[],
  as: AsLines,
  where: { step?: number; about?: readonly [number, number] } = {},
  make: () => string = newObjectId,
): Pasted {
  const read = as.objects(lines);
  const frame = read && frameOf(read);
  if (!read || !frame) {
    return { doc, ids: [] };
  }
  const taken = new Set(doc.objects.map(object => object.id));
  const ids = new Map<string, string>();
  for (const { id } of read) {
    let now = make();
    while (taken.has(now)) {
      now = make();
    }
    taken.add(now);
    ids.set(id, now);
  }
  const first = orderOf(doc, false);
  const orders = new Map(stacked(read).map((object, at) => [object.id, first + at]));
  const far = PASTE_STEP * (where.step ?? 1);
  const [dx, dy] = where.about
    ? [where.about[0] - (frame.x + frame.width / 2), where.about[1] - (frame.y + frame.height / 2)]
    : [far, far];
  const end = (of: ScribblesEnd): ScribblesEnd =>
    of.object === undefined ? of : { ...of, object: ids.get(of.object) };
  const copies = read.map(object => {
    const copy = {
      ...object,
      id: present(ids.get(object.id), 'ids.get(object.id)'),
      order: present(orders.get(object.id), 'orders.get(object.id)'),
    };
    return moved(copy.type === 'line' ? { ...copy, from: end(copy.from), to: end(copy.to) } : copy, dx, dy);
  });
  return { doc: { ...doc, objects: [...doc.objects, ...copies] }, ids: copies.map(copy => copy.id) };
}

/* What is cut: the lines a copy gives, and the drawing a removal leaves. */
export const cut = (
  doc: ScribblesDocument,
  ids: readonly string[],
  as: AsLines,
): { lines: string[]; doc: ScribblesDocument } => ({ lines: copied(doc, ids, as), doc: remove(doc, ids) });
/* What is selected once more, a step beside itself: a copy that is pasted at once. */
export const duplicate = (doc: ScribblesDocument, ids: readonly string[], as: AsLines, make?: () => string): Pasted =>
  paste(doc, copied(doc, ids, as), as, {}, make);

/* ---- the order of objects (research R3) ------------------------------------------------------------------------ */

/* the objects of a drawing from the one that lies under all, and which of them are named */
function lying(doc: ScribblesDocument, ids: readonly string[]): { stack: ScribblesObject[]; named: Set<string> } {
  const has = new Set(ids);
  const stack = stacked(doc.objects);
  return { stack, named: new Set(stack.filter(object => has.has(object.id)).map(object => object.id)) };
}
/* a drawing whose objects have the numbers that are given for them; an object that has its number is the one it was */
const numbered = (doc: ScribblesDocument, to: ReadonlyMap<string, number>): ScribblesDocument =>
  changed(doc, [...to.keys()], object => {
    const order = to.get(object.id);
    return order === undefined || order === object.order ? object : { ...object, order };
  });
/* What is selected lies over everything, or under everything (FR-043): it gets the numbers after the highest of the
   others, or before the lowest, in the order it had among itself, and no other object changes. What lies there
   already is left. */
function toEnd(doc: ScribblesDocument, ids: readonly string[], front: boolean): ScribblesDocument {
  const { stack, named } = lying(doc, ids);
  const rest = stack.filter(object => !named.has(object.id));
  if (!named.size || !rest.length) {
    return doc;
  }
  /* it is there where none of the others lies beyond the nearest of it */
  const beyond = front ? stack.slice(-named.size) : stack.slice(0, named.size);
  if (beyond.every(object => named.has(object.id))) {
    return doc;
  }
  const edge = front ? nth(rest, rest.length - 1).order + 1 : nth(rest, 0).order - named.size;
  return numbered(
    doc,
    new Map(stack.filter(object => named.has(object.id)).map((object, at) => [object.id, edge + at])),
  );
}
export const toFront = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => toEnd(doc, ids, true);
export const toBack = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => toEnd(doc, ids, false);

/* What is selected goes one step in the order (FR-043): each of it, and those of it that lie together as one, passes
   the nearest object over it, or under it, and the two swap their numbers, so that the selection and what it passed
   change and no other. Where two have one number, of which the id decides, the one that is to lie higher gets the
   next number, and so do those over it that this reaches. What has nothing to pass is left. */
function step(doc: ScribblesDocument, ids: readonly string[], up: boolean): ScribblesDocument {
  const { stack, named } = lying(doc, ids);
  if (!named.size || named.size === stack.length) {
    return doc;
  }
  const numbers = stack.map(object => object.order);
  const to = [...stack];
  const pass = (at: number, by: number): void => {
    if (named.has(nth(to, at).id) && !named.has(nth(to, at + by).id)) {
      [to[at], to[at + by]] = [nth(to, at + by), nth(to, at)];
    }
  };
  if (up) {
    for (let at = to.length - 2; at >= 0; at--) {
      pass(at, 1);
    }
  } else {
    for (let at = 1; at < to.length; at++) {
      pass(at, -1);
    }
  }
  if (to.every((object, at) => object === stack[at])) {
    return doc;
  }
  const orders = new Map<string, number>();
  let under: { order: number; id: string } | undefined;
  to.forEach((object, at) => {
    const lies = under && (nth(numbers, at) < under.order || (numbers[at] === under.order && object.id < under.id));
    under = { order: lies ? present(under, 'under').order + 1 : nth(numbers, at), id: object.id };
    orders.set(object.id, under.order);
  });
  return numbered(doc, orders);
}
export const forward = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => step(doc, ids, true);
export const backward = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => step(doc, ids, false);
