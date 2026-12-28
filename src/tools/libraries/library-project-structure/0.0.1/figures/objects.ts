/* The canvas of a project's structure as a shared document (spec 102): each element and each arrow an object of its own,
   known by its id, so that a change is the elements and arrows it adds, changes or takes away, and two participants
   that move two elements at once change two objects. Each keeps its place in its list by a number (collaborate's order).
   An arrow whose element another person took away meanwhile stays, and is reported as leading nowhere. Nothing here
   draws. */
import type { Lines, Shared, SharingKit } from '../../../../ide/ide-collaboration/0.0.1/public';
import { newShortGuid } from '../../../../../core/platform/ids';
import { isTypeForm } from '../source';
import type { StructureDocument, StructureElement, StructureRelation } from '../document';
import { knownAs } from '../../../../../core/platform/fields';
import { nth, present } from '../../../../../core/platform/present';

/* an element of each sort without its id */
type Unnamed<E> = E extends unknown ? Omit<E, 'id'> : never;
/* an element (`e.` and its id) and an arrow (`r.` and its id), each with the number of its place in its list */
interface ElementObject {
  id: string;
  t: 'e';
  order: number;
  of: Unnamed<StructureElement>;
}
interface RelationObject {
  id: string;
  t: 'r';
  order: number;
  of: Omit<StructureRelation, 'id'>;
}
export type StructureObject = ElementObject | RelationObject;
export type StructureShared = Shared<StructureObject>;

/* an id an element or an arrow may have, short enough that it is one of the protocol with what tells which it is */
const ID = /^\S{1,60}$/;
const MOST_TEXT = 100_000;
/* the members of each sort, in the order a line has them, and which may be left out */
const PLACE = ['x', 'y', 'width', 'height'] as const;
const MEMBERS: Readonly<Record<string, readonly string[]>> = {
  type: ['is', ...PLACE, 'type', 'form', 'file', 'figure'],
  figure: ['is', ...PLACE, 'figure', 'label'],
  note: ['is', ...PLACE, 'text', 'of', 'colour', 'author', 'addedAt'],
  relation: ['from', 'to', 'fromAnchor', 'toAnchor', 'label'],
};
const OPTIONAL: Readonly<Record<string, readonly string[]>> = {
  type: ['figure'],
  figure: [],
  note: ['of', 'author', 'addedAt'],
  relation: ['fromAnchor', 'toAnchor', 'label'],
};

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const sortOf = (object: { t: unknown; of: unknown }): string =>
  object.t === 'r' ? 'relation' : isObject(object.of) && typeof object.of.is === 'string' ? object.of.is : '';

/* the members of an object in the one order its sort has them in, so that the same object is the same line */
function ordered(sort: string, of: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries((MEMBERS[sort] ?? []).flatMap(key => (of[key] === undefined ? [] : [[key, of[key]]])));
}
export const lineOfStructure = (object: StructureObject): string =>
  JSON.stringify({
    id: object.id,
    t: object.t,
    order: object.order,
    of: ordered(sortOf(object), object.of),
  });

/* the object a line holds, where it is one a canvas can hold */
export function structureOfLine(line: string): StructureObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isObject(value) || Object.keys(value).some(key => !['id', 't', 'order', 'of'].includes(key))) {
    return undefined;
  }
  const { id, t, order, of } = value;
  if ((t !== 'e' && t !== 'r') || typeof id !== 'string' || !id.startsWith(`${t}.`) || !ID.test(id.slice(2))) {
    return undefined;
  }
  if (!isNumber(order) || !isObject(of)) {
    return undefined;
  }
  const sort = sortOf({ t, of });
  if (!Object.hasOwn(MEMBERS, sort) || (t === 'e') === (sort === 'relation')) {
    return undefined;
  }
  if (Object.keys(of).some(key => !present(MEMBERS[sort], 'MEMBERS[sort]').includes(key))) {
    return undefined;
  }
  for (const key of present(MEMBERS[sort], 'MEMBERS[sort]')) {
    if (of[key] === undefined) {
      if (!present(OPTIONAL[sort], 'OPTIONAL[sort]').includes(key)) {
        return undefined;
      }
    } else if (!((PLACE as readonly string[]).includes(key) ? isNumber(of[key]) : isText(of[key]))) {
      return undefined;
    }
  }
  if (sort === 'type' && !isTypeForm(of.form)) {
    return undefined;
  }
  if (sort === 'relation' && !(ID.test(of.from as string) && ID.test(of.to as string))) {
    return undefined;
  }
  return knownAs(value);
}

export const STRUCTURE_LINES: Lines<StructureObject> = { lineOf: lineOfStructure, objectOf: structureOfLine };

export const isStructureDocument = (value: unknown): value is StructureDocument =>
  isObject(value) && Array.isArray(value.elements) && Array.isArray(value.relations);

/* the canvas, made of its objects: its elements and arrows, each list by the numbers of their places */
export function structureDocOf(shared: StructureShared): StructureDocument {
  const objects = [...shared.objects].sort((a, b) => a.order - b.order);
  return {
    elements: objects.flatMap(object => (object.t === 'e' ? [{ id: object.id.slice(2), ...object.of }] : [])),
    relations: objects.flatMap(object => (object.t === 'r' ? [{ id: object.id.slice(2), ...object.of }] : [])),
  };
}

/* The canvas with an id for every element and arrow that has none it can be shared by: one that is empty, too long or
   held already gets a new one, and an arrow that named an element by the id it no longer has names it by its new one. */
export function withIds(given: StructureDocument): StructureDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const one of doc.elements) {
    if (!ID.test(one.id) || taken.has(one.id)) {
      const id = newShortGuid();
      if (one.id && !taken.has(one.id)) {
        renamed.set(one.id, id);
      }
      one.id = id;
    }
    taken.add(one.id);
  }
  for (const one of doc.relations) {
    if (!ID.test(one.id) || taken.has(one.id)) {
      one.id = newShortGuid();
    }
    taken.add(one.id);
    one.from = renamed.get(one.from) ?? one.from;
    one.to = renamed.get(one.to) ?? one.to;
  }
  return doc;
}

/* The objects of a canvas a person changed, keeping the numbers of the elements and arrows that kept their places. The
   numbers are collaborate's (ordersOf, what it hands the tool's form). */
export function structureSharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: StructureDocument,
  before?: StructureShared,
): StructureShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const elementIds = doc.elements.map(one => `e.${one.id}`);
  const relationIds = doc.relations.map(one => `r.${one.id}`);
  const elementOrders = ordersOf(elementIds, was);
  const relationOrders = ordersOf(relationIds, was);
  return {
    objects: [
      ...doc.elements.map(({ id: _id, ...of }, at): StructureObject => ({
        id: nth(elementIds, at),
        t: 'e',
        order: nth(elementOrders, at),
        of: ordered(of.is, of) as ElementObject['of'],
      })),
      ...doc.relations.map(({ id: _id, ...of }, at): StructureObject => ({
        id: nth(relationIds, at),
        t: 'r',
        order: nth(relationOrders, at),
        of: ordered('relation', of) as RelationObject['of'],
      })),
    ],
  };
}

/* whether a canvas is to be written once before it is shared: one whose elements or arrows have no id to share it by */
export function needsIds(doc: StructureDocument): boolean {
  const seen = new Set<string>();
  return [...doc.elements, ...doc.relations].some(one => {
    if (!ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}
