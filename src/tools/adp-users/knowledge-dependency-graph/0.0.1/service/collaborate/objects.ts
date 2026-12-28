/* A dependency graph as a shared document (spec 102, applied to the dependency graph): each node and each dependency an
   object of its own, known by its id, so that a change is the nodes and dependencies it adds, changes or takes away,
   and two participants that move two nodes at once change two objects. Each keeps its place in its list by a number
   (collaborate's order), so that a node added by one person and a node added by another both stay, each where it was
   put. A dependency names its nodes by their ids, so one whose node another person took away meanwhile stays, and is
   what the graph reports as naming no node, as ADP keeps such a dependency. Nothing here draws. */
import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { DependencyDocument, DependencyNode, DependencyRelation } from '../../document';
import { current, freeId, isEarlier } from '../../client/operations';
import { nth } from '../../../../../../core/platform/present';

/* a node (`n.` and its id) and a dependency (`d.` and its id), each with the number of its place in its list */
export type DependencyObject =
  | ({ id: string; t: 'n'; order: number } & Omit<DependencyNode, 'id'>)
  | ({ id: string; t: 'd'; order: number } & Omit<DependencyRelation, 'id'>);
export type DependencyShared = Shared<DependencyObject>;
type NodeObject = Extract<DependencyObject, { t: 'n' }>;
type RelationObject = Extract<DependencyObject, { t: 'd' }>;

/* an id a node or a dependency may have, short enough that it is one of the protocol with what tells which it is */
const ID = /^\S{1,60}$/;
const MOST_TEXT = 100_000;
const STATES = new Set(['done', 'doing', 'blocked', 'todo']);
const KEYS = {
  n: ['id', 't', 'order', 'label', 'x', 'row', 'link', 'state', 'owner'],
  d: ['id', 't', 'order', 'from', 'to', 'label'],
} as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfDependency(object: DependencyObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a dependency graph can hold */
export function dependencyOfLine(line: string): DependencyObject | undefined {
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
  if (t !== 'n' && t !== 'd') {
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
  if (t === 'n') {
    if (!isText(object.label) || !isNumber(object.x) || !Number.isSafeInteger(object.row)) {
      return undefined;
    }
    for (const key of ['link', 'owner'] as const) {
      if (object[key] !== undefined && !isText(object[key])) {
        return undefined;
      }
    }
    if (object.state !== undefined && !STATES.has(object.state as string)) {
      return undefined;
    }
    return object as DependencyObject;
  }
  if (typeof object.from !== 'string' || typeof object.to !== 'string') {
    return undefined;
  }
  if (!ID.test(object.from) || !ID.test(object.to)) {
    return undefined;
  }
  if (object.label !== undefined && !isText(object.label)) {
    return undefined;
  }
  return object as DependencyObject;
}

export const DEPENDENCY_LINES: Lines<DependencyObject> = { lineOf: lineOfDependency, objectOf: dependencyOfLine };

/* the graph, made of its objects: its nodes and dependencies, each list by the numbers of their places */
export function dependencyDocOf(shared: DependencyShared): DependencyDocument {
  const sorted = <O extends DependencyObject>(t: O['t']): O[] =>
    shared.objects.filter((object): object is O => object.t === t).sort((a, b) => a.order - b.order);
  return {
    elements: sorted<NodeObject>('n').map((node): DependencyNode => ({
      id: node.id.slice(2),
      label: node.label,
      x: node.x,
      row: node.row,
      ...(node.link !== undefined ? { link: node.link } : {}),
      ...(node.state !== undefined ? { state: node.state } : {}),
      ...(node.owner !== undefined ? { owner: node.owner } : {}),
    })),
    relations: sorted<RelationObject>('d').map((relation): DependencyRelation => ({
      id: relation.id.slice(2),
      from: relation.from,
      to: relation.to,
      ...(relation.label !== undefined ? { label: relation.label } : {}),
    })),
  };
}

/* The graph with an id for every node and dependency that has none it can be shared by: one that is empty, too long,
   or held already by a node or dependency before it gets a new one, and a dependency that named a node by the id it
   no longer has names it by its new one. A graph in the form from before is the graph of now first. */
export function withIds(given: DependencyDocument): DependencyDocument {
  const doc = structuredClone(current(given));
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const node of doc.elements) {
    if (!ID.test(node.id) || taken.has(node.id)) {
      const id = freeId(doc);
      if (node.id && !renamed.has(node.id) && !taken.has(node.id)) {
        renamed.set(node.id, id);
      }
      node.id = id;
    }
    taken.add(node.id);
  }
  for (const relation of doc.relations) {
    if (!ID.test(relation.id) || taken.has(relation.id)) {
      relation.id = freeId(doc);
    }
    taken.add(relation.id);
    relation.from = renamed.get(relation.from) ?? relation.from;
    relation.to = renamed.get(relation.to) ?? relation.to;
  }
  return doc;
}

/* The objects of a graph a person changed, keeping the numbers of the nodes and dependencies that kept their places.
   The numbers are collaborate's (ordersOf, what it hands the tool's form). */
export function dependencySharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: DependencyDocument,
  before?: DependencyShared,
): DependencyShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const nodeIds = doc.elements.map(node => `n.${node.id}`);
  const relationIds = doc.relations.map(relation => `d.${relation.id}`);
  const nodeOrders = ordersOf(nodeIds, was);
  const relationOrders = ordersOf(relationIds, was);
  return {
    objects: [
      ...doc.elements.map((node, at): DependencyObject => ({
        id: nth(nodeIds, at),
        t: 'n',
        order: nth(nodeOrders, at),
        label: node.label,
        x: node.x,
        row: node.row,
        ...(node.link !== undefined ? { link: node.link } : {}),
        ...(node.state !== undefined ? { state: node.state } : {}),
        ...(node.owner !== undefined ? { owner: node.owner } : {}),
      })),
      ...doc.relations.map((relation, at): DependencyObject => ({
        id: nth(relationIds, at),
        t: 'd',
        order: nth(relationOrders, at),
        from: relation.from,
        to: relation.to,
        ...(relation.label !== undefined ? { label: relation.label } : {}),
      })),
    ],
  };
}

/* whether a graph is to be written once before it is shared: one in the form from before, or one whose nodes or
   dependencies have no id it can be shared by */
export function dependenciesNeedIds(doc: DependencyDocument): boolean {
  if (isEarlier(doc)) {
    return true;
  }
  const seen = new Set<string>();
  return [...doc.elements, ...doc.relations].some(one => {
    if (!ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}

/* a dependency graph, of now or from before */
export const isDependencyDocument = (value: unknown): value is DependencyDocument =>
  isEarlier(value) ||
  (typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as DependencyDocument).elements) &&
    Array.isArray((value as DependencyDocument).relations));
