/* A Sankey diagram as a shared document (spec 102, applied to the Sankey diagram): each node and each flow an object of
   its own, known by its id, and the keys of the whole diagram (its version, format, whose colour a flow takes and its
   thickness) one object more, so that a change is the nodes and flows it adds, changes or takes away, and two
   participants that change the values of two flows at once change two objects. Each node and flow keeps its place in
   its list by a number (collaborate's order), so that a node added by one person and a node added by another both stay,
   each where it was put, and the order of the nodes of a column is what it was. A flow names its nodes by their ids,
   so one whose node another person took away meanwhile stays, and is what the diagram reports as naming no node.
   Nothing here draws. */
import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { SankeyDocument, SankeyFlow, SankeyNode } from '../../document';
import { freeId } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';

type Settings = Omit<SankeyDocument, 'nodes' | 'flows'>;
/* a node (`n.` and its id), a flow (`f.` and its id), each with the number of its place in its list, and the keys of
   the diagram (`d.diagram`) */
export type SankeyObject =
  | ({ id: string; t: 'n'; order: number } & Omit<SankeyNode, 'id'>)
  | ({ id: string; t: 'f'; order: number } & Omit<SankeyFlow, 'id'>)
  | ({ id: string; t: 'd'; order: number } & Settings);
export type SankeyShared = Shared<SankeyObject>;
type NodeObject = Extract<SankeyObject, { t: 'n' }>;
type FlowObject = Extract<SankeyObject, { t: 'f' }>;
type DiagramObject = Extract<SankeyObject, { t: 'd' }>;

/* an id a node or a flow may have, short enough that it is one of the protocol with what tells which it is */
const ID = /^\S{1,60}$/;
const DIAGRAM = 'd.diagram';
const MOST_TEXT = 100_000;
const KEYS = {
  n: ['id', 't', 'order', 'name', 'color', 'note', 'format', 'column', 'description', 'link'],
  f: ['id', 't', 'order', 'from', 'to', 'value', 'step', 'color', 'description'],
  d: ['id', 't', 'order', 'sankey', 'format', 'flow-color', 'thickness'],
} as const;
const TEXTS = {
  n: ['color', 'note', 'format', 'description', 'link'],
  f: ['color', 'description'],
  d: ['format', 'flow-color'],
} as const;
const NUMBERS = { n: ['column'], f: ['value', 'step'], d: ['thickness'] } as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfSankey(object: SankeyObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a Sankey diagram can hold */
export function sankeyOfLine(text: string): SankeyObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'n' && t !== 'f' && t !== 'd') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string' || !isNumber(object.order)) {
    return undefined;
  }
  if (t === 'd' ? object.id !== DIAGRAM : !object.id.startsWith(`${t}.`) || !ID.test(object.id.slice(2))) {
    return undefined;
  }
  for (const key of TEXTS[t] as readonly string[]) {
    if (object[key] !== undefined && !isText(object[key])) {
      return undefined;
    }
  }
  for (const key of NUMBERS[t] as readonly string[]) {
    if (object[key] !== undefined && !isNumber(object[key])) {
      return undefined;
    }
  }
  if (t === 'n' && !isText(object.name)) {
    return undefined;
  }
  if (t === 'f' && (typeof object.from !== 'string' || typeof object.to !== 'string')) {
    return undefined;
  }
  if (t === 'f' && (!ID.test(object.from as string) || !ID.test(object.to as string))) {
    return undefined;
  }
  if (t === 'd' && !isNumber(object.sankey)) {
    return undefined;
  }
  return object as SankeyObject;
}

export const SANKEY_LINES: Lines<SankeyObject> = { lineOf: lineOfSankey, objectOf: sankeyOfLine };

/* what an object holds of a node, a flow or the diagram, its members in their order and none it leaves out */
const membersOf = <T extends object>(one: T, keys: readonly string[]): T =>
  Object.fromEntries(
    keys.flatMap(key => {
      const value = (one as Record<string, unknown>)[key];
      return value === undefined ? [] : [[key, value]];
    }),
  ) as T;
const NODE_KEYS = KEYS.n.slice(3);
const FLOW_KEYS = KEYS.f.slice(3);
const DIAGRAM_KEYS = KEYS.d.slice(3);

/* the diagram, made of its objects: its keys, and its nodes and flows, each list by the numbers of their places */
export function sankeyDocOf(shared: SankeyShared): SankeyDocument {
  const sorted = <O extends SankeyObject>(t: O['t']): O[] =>
    shared.objects.filter((object): object is O => object.t === t).sort((a, b) => a.order - b.order);
  const diagram = sorted<DiagramObject>('d')[0];
  return {
    ...(diagram ? membersOf<Settings>(diagram, DIAGRAM_KEYS) : { sankey: 1 }),
    nodes: sorted<NodeObject>('n').map((node): SankeyNode => ({
      id: node.id.slice(2),
      ...membersOf<Omit<SankeyNode, 'id'>>(node, NODE_KEYS),
    })),
    flows: sorted<FlowObject>('f').map((flow): SankeyFlow => ({
      id: flow.id.slice(2),
      ...membersOf<Omit<SankeyFlow, 'id'>>(flow, FLOW_KEYS),
    })),
  };
}

/* The diagram with an id for every node and flow that has none it can be shared by: one that is empty, too long, or
   held already by a node or flow before it gets a new one, and a flow that named a node by the id it no longer has
   names it by its new one. */
export function withIds(given: SankeyDocument): SankeyDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const node of doc.nodes) {
    if (!ID.test(node.id) || taken.has(node.id)) {
      const id = freeId(doc);
      if (node.id && !renamed.has(node.id) && !taken.has(node.id)) {
        renamed.set(node.id, id);
      }
      node.id = id;
    }
    taken.add(node.id);
  }
  for (const flow of doc.flows) {
    if (!ID.test(flow.id) || taken.has(flow.id)) {
      flow.id = freeId(doc);
    }
    taken.add(flow.id);
    flow.from = renamed.get(flow.from) ?? flow.from;
    flow.to = renamed.get(flow.to) ?? flow.to;
  }
  return doc;
}

/* The objects of a diagram a person changed, keeping the numbers of the nodes and flows that kept their places. The
   numbers are collaborate's (ordersOf, what it hands the tool's form). */
export function sankeySharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: SankeyDocument,
  before?: SankeyShared,
): SankeyShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const nodeIds = doc.nodes.map(node => `n.${node.id}`);
  const flowIds = doc.flows.map(flow => `f.${flow.id}`);
  const nodeOrders = ordersOf(nodeIds, was);
  const flowOrders = ordersOf(flowIds, was);
  return {
    objects: [
      { id: DIAGRAM, t: 'd', order: 0, ...membersOf<Settings>(doc, DIAGRAM_KEYS) },
      ...doc.nodes.map((node, at): SankeyObject => ({
        id: nth(nodeIds, at),
        t: 'n',
        order: nth(nodeOrders, at),
        ...membersOf<Omit<SankeyNode, 'id'>>(node, NODE_KEYS),
      })),
      ...doc.flows.map((flow, at): SankeyObject => ({
        id: nth(flowIds, at),
        t: 'f',
        order: nth(flowOrders, at),
        ...membersOf<Omit<SankeyFlow, 'id'>>(flow, FLOW_KEYS),
      })),
    ] as SankeyObject[],
  };
}

/* whether a diagram is to be written once before it is shared: one whose nodes or flows have no id it can be shared by */
export function sankeyNeedsIds(doc: SankeyDocument): boolean {
  const seen = new Set<string>();
  return [...doc.nodes, ...doc.flows].some(one => {
    if (!ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}

/* a Sankey diagram */
export const isSankeyDocument = (value: unknown): value is SankeyDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as SankeyDocument).nodes) &&
  Array.isArray((value as SankeyDocument).flows);
