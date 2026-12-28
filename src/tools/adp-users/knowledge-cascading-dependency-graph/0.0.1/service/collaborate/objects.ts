/* A cascading dependency graph as a shared document (spec 102): each element and each dependency an object of its own,
   known by its id, so that a change is the elements and dependencies it adds, changes or takes away, and two people who
   change two elements at once change two objects. Each keeps its place in its list by a number (collaborate's order),
   so that what one person adds and what another adds both stay, each where it was put. A dependency names its elements
   by their ids, so one whose element another person took away meanwhile stays, and is what the graph reports as naming
   no element. The states are never shared: every page works them out from the graph it holds. Nothing here draws. */
import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { CascadingDependency, CascadingDocument, CascadingElement } from '../../document';
import { freeId } from '../../format/operations';
import { ID, LEAST, MOST, ROUTES, STRAIGHT } from '../../disk/values';
import { nth } from '../../../../../../core/platform/present';

/* an element (`e.` and its id) and a dependency (`d.` and its id), each with the number of its place in its list */
export type CascadingObject =
  | ({ id: string; t: 'e'; order: number } & Omit<CascadingElement, 'id'>)
  | ({ id: string; t: 'd'; order: number } & Omit<CascadingDependency, 'id'>);
export type CascadingShared = Shared<CascadingObject>;
type ElementObject = Extract<CascadingObject, { t: 'e' }>;
type DependencyObject = Extract<CascadingObject, { t: 'd' }>;

const MOST_TEXT = 100_000;
const KEYS = {
  e: ['id', 't', 'order', 'name', 'x', 'y', 'knockout', 'warning', 'critical'],
  d: ['id', 't', 'order', 'from', 'to', 'route'],
} as const;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isPercent = (value: unknown): value is number =>
  isNumber(value) && Number.isInteger(value) && value >= LEAST && value <= MOST;

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfCascading(object: CascadingObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a cascading dependency graph can hold */
export function cascadingOfLine(line: string): CascadingObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'e' && t !== 'd') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string' || !object.id.startsWith(`${t}.`) || !ID.test(object.id.slice(2))) {
    return undefined;
  }
  if (!isNumber(object.order)) {
    return undefined;
  }
  if (t === 'e') {
    if (typeof object.name !== 'string' || object.name.length > MOST_TEXT) {
      return undefined;
    }
    if (!isNumber(object.x) || !isNumber(object.y) || !isPercent(object.knockout)) {
      return undefined;
    }
    if (object.warning !== undefined && !isPercent(object.warning)) {
      return undefined;
    }
    if (object.critical !== undefined && object.critical !== true) {
      return undefined;
    }
    return object as CascadingObject;
  }
  if (typeof object.from !== 'string' || typeof object.to !== 'string') {
    return undefined;
  }
  if (!ID.test(object.from) || !ID.test(object.to)) {
    return undefined;
  }
  /* a straight line is shared as none */
  if (
    object.route !== undefined &&
    (object.route === STRAIGHT || !(ROUTES as readonly unknown[]).includes(object.route))
  ) {
    return undefined;
  }
  return object as CascadingObject;
}

export const CASCADING_LINES: Lines<CascadingObject> = { lineOf: lineOfCascading, objectOf: cascadingOfLine };

/* the graph, made of its objects: its elements and dependencies, each list by the numbers of their places */
export function cascadingDocOf(shared: CascadingShared): CascadingDocument {
  const sorted = <O extends CascadingObject>(t: O['t']): O[] =>
    shared.objects.filter((object): object is O => object.t === t).sort((a, b) => a.order - b.order);
  return {
    elements: sorted<ElementObject>('e').map((one): CascadingElement => ({
      id: one.id.slice(2),
      name: one.name,
      x: one.x,
      y: one.y,
      knockout: one.knockout,
      ...(one.warning !== undefined ? { warning: one.warning } : {}),
      ...(one.critical ? { critical: true } : {}),
    })),
    dependencies: sorted<DependencyObject>('d').map((one): CascadingDependency => ({
      id: one.id.slice(2),
      from: one.from,
      to: one.to,
      ...(one.route ? { route: one.route } : {}),
    })),
  };
}

/* The graph with an id for every element and dependency that has none it can be shared by: one held already by an
   element or dependency before it gets a new one, and a dependency names the element by its new id. */
export function withIds(given: CascadingDocument): CascadingDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const element of doc.elements) {
    if (!ID.test(element.id) || taken.has(element.id)) {
      const id = freeId(doc);
      if (element.id && !renamed.has(element.id) && !taken.has(element.id)) {
        renamed.set(element.id, id);
      }
      element.id = id;
    }
    taken.add(element.id);
  }
  for (const one of doc.dependencies) {
    if (!ID.test(one.id) || taken.has(one.id)) {
      one.id = freeId(doc);
    }
    taken.add(one.id);
    one.from = renamed.get(one.from) ?? one.from;
    one.to = renamed.get(one.to) ?? one.to;
  }
  return doc;
}

/* The objects of a graph a person changed, keeping the numbers of the elements and dependencies that kept their places
   (collaborate's ordersOf, which it hands the tool's form). */
export function cascadingSharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: CascadingDocument,
  before?: CascadingShared,
): CascadingShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const elementIds = doc.elements.map(one => `e.${one.id}`);
  const dependencyIds = doc.dependencies.map(one => `d.${one.id}`);
  const elementOrders = ordersOf(elementIds, was);
  const dependencyOrders = ordersOf(dependencyIds, was);
  return {
    objects: [
      ...doc.elements.map((one, at): CascadingObject => ({
        id: nth(elementIds, at),
        t: 'e',
        order: nth(elementOrders, at),
        name: one.name,
        x: one.x,
        y: one.y,
        knockout: one.knockout,
        ...(one.warning !== undefined ? { warning: one.warning } : {}),
        ...(one.critical ? { critical: true } : {}),
      })),
      ...doc.dependencies.map((one, at): CascadingObject => ({
        id: nth(dependencyIds, at),
        t: 'd',
        order: nth(dependencyOrders, at),
        from: one.from,
        to: one.to,
        ...(one.route && one.route !== STRAIGHT ? { route: one.route } : {}),
      })),
    ],
  };
}

/* whether a graph is to be written once before it is shared: one whose elements or dependencies have no id it can be
   shared by */
export function cascadingNeedsIds(doc: CascadingDocument): boolean {
  const seen = new Set<string>();
  return [...doc.elements, ...doc.dependencies].some(one => {
    if (!ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}

export const isCascadingDocument = (value: unknown): value is CascadingDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as CascadingDocument).elements) &&
  Array.isArray((value as CascadingDocument).dependencies);
