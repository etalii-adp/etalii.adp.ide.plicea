/* A mind map as a shared document (spec 102, applied to the mind map): its nodes, each an object of its own with the
   id of the node it is under and its order among its siblings, so that a change is the nodes it adds, changes or
   takes away, and two participants that change two nodes at once change two objects. A node's order is a number: a
   node that is added or moved gets one between those of the nodes it comes between, and every other node keeps its
   own, so that two nodes moved at once among the same siblings each go where they were put. The tree a mind map is
   written as is made from the nodes, and the nodes from the tree, keeping the orders the nodes had. A node keeps its id
   in the file (`id`), which is how the nodes are known again in the tree a person changed. Nothing here draws. */
import type { Lines, Shared } from '../../../../../core/storage/collaborate/patch';

/* a node of a mind map as its file holds it, as the mind map's own tool has it */
export interface MindTreeNode {
  id?: string;
  text: string;
  note?: string;
  link?: string;
  colour?: string;
  folded?: boolean;
  children?: MindTreeNode[];
}
export interface MindTree {
  root: MindTreeNode;
}

/* a node as a shared object: under parent ('' for the central topic), at order among its siblings */
export interface MindObject {
  id: string;
  parent: string;
  order: number;
  text: string;
  note?: string;
  link?: string;
  colour?: string;
  folded?: true;
}
export type MindShared = Shared<MindObject>;

/* an id a node may have: what an id of the protocol may be, of letters, digits, - and _ */
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const ID_LENGTH = 12;
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
/* a new id of a node, at random */
export const newNodeId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(ID_LENGTH))].map(byte => DIGITS[byte % DIGITS.length]).join('');

const MOST_TEXT = 100_000;
const KEYS = new Set(['id', 'parent', 'order', 'text', 'note', 'link', 'colour', 'folded']);
const optional = (value: unknown): boolean =>
  value === undefined || (typeof value === 'string' && value.length <= MOST_TEXT);

/* a node as one line: its members in one order, so that the same node is the same line */
export function lineOfNode(node: MindObject): string {
  return JSON.stringify({
    id: node.id,
    parent: node.parent,
    order: node.order,
    text: node.text,
    ...(node.note !== undefined ? { note: node.note } : {}),
    ...(node.link !== undefined ? { link: node.link } : {}),
    ...(node.colour !== undefined ? { colour: node.colour } : {}),
    ...(node.folded ? { folded: true } : {}),
  });
}
/* the node a line holds, where it is one a mind map can hold */
export function nodeOfLine(line: string): MindObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const node = value as Record<string, unknown>;
  if (Object.keys(node).some(key => !KEYS.has(key))) return undefined;
  if (typeof node.id !== 'string' || !ID.test(node.id)) return undefined;
  if (typeof node.parent !== 'string' || (node.parent !== '' && !ID.test(node.parent))) return undefined;
  if (node.parent === node.id) return undefined;
  if (typeof node.order !== 'number' || !Number.isFinite(node.order)) return undefined;
  if (typeof node.text !== 'string' || node.text.length > MOST_TEXT) return undefined;
  if (!optional(node.note) || !optional(node.link) || !optional(node.colour)) return undefined;
  if (node.folded !== undefined && node.folded !== true) return undefined;
  return node as unknown as MindObject;
}

/* the nodes under each node, in their order; two of the same order by their ids */
function underEach(objects: readonly MindObject[]): Map<string, MindObject[]> {
  const under = new Map<string, MindObject[]>();
  for (const object of objects) {
    const row = under.get(object.parent) ?? [];
    row.push(object);
    under.set(object.parent, row);
  }
  for (const row of under.values())
    row.sort((one, other) => one.order - other.order || (one.id < other.id ? -1 : one.id > other.id ? 1 : 0));
  return under;
}

/* The nodes that are in the mind map: those under its central topic, which is the first node under none. A node whose
   branch was taken away while another added it, or one that is under none besides the central topic, is in it no
   more, at the host and at every guest alike. Two nodes that were each moved under the other at once, by two people,
   are under each other and under nothing else: of such a ring of nodes, the one of the least id goes under the
   central topic, with the others under it as they are, so that no one's nodes are lost, alike everywhere. */
export function settledNodes(document: MindShared): MindShared {
  let objects = document.objects;
  let under = underEach(objects);
  const root = under.get('')?.[0];
  if (!root) return { ...document, objects: [] };
  const kept = new Set<string>();
  const keep = (from: MindObject): void => {
    const walk = [from];
    while (walk.length) {
      const node = walk.pop()!;
      if (kept.has(node.id)) continue;
      kept.add(node.id);
      walk.push(...(under.get(node.id) ?? []));
    }
  };
  keep(root);
  const byId = new Map(objects.map(object => [object.id, object]));
  for (const object of objects) {
    if (kept.has(object.id)) continue;
    /* up from the node, until a node of the map, a node that is gone, or a node met before: a ring */
    const seen: MindObject[] = [];
    let at: MindObject | undefined = object;
    while (at && !kept.has(at.id) && !seen.includes(at)) {
      seen.push(at);
      at = at.parent ? byId.get(at.parent) : undefined;
    }
    if (!at || kept.has(at.id)) continue;
    const ring = seen.slice(seen.indexOf(at));
    const least = ring.reduce((one, other) => (other.id < one.id ? other : one));
    const rescued: MindObject = { ...least, parent: root.id };
    objects = objects.map(one => (one === least ? rescued : one));
    byId.set(least.id, rescued);
    under = underEach(objects);
    keep(rescued);
  }
  return kept.size === document.objects.length && objects === document.objects
    ? document
    : { ...document, objects: objects.filter(object => kept.has(object.id)) };
}

export const MIND_LINES: Lines<MindObject> = {
  lineOf: lineOfNode,
  objectOf: nodeOfLine,
  settled: settledNodes,
};

/* ---- the tree, from the nodes and back --------------------------------------------------------------------------- */

/* the tree of a mind map, made of its nodes; one without a central topic has a new one */
export function treeOf(document: MindShared): MindTree {
  const under = underEach(document.objects);
  const root = under.get('')?.[0];
  const made = (node: MindObject, seen: Set<string>): MindTreeNode => {
    seen.add(node.id);
    const children = (under.get(node.id) ?? []).filter(child => !seen.has(child.id)).map(child => made(child, seen));
    return {
      id: node.id,
      text: node.text,
      ...(node.note !== undefined ? { note: node.note } : {}),
      ...(node.link !== undefined ? { link: node.link } : {}),
      ...(node.colour !== undefined ? { colour: node.colour } : {}),
      ...(node.folded ? { folded: true } : {}),
      ...(children.length ? { children } : {}),
    };
  };
  return { root: root ? made(root, new Set()) : { id: newNodeId(), text: 'Central topic' } };
}

/* The places of a row of siblings that keep the order they had: the longest run of them, from the first to the last,
   whose orders go up (a longest increasing subsequence). The others were added or moved. */
function keeping(orders: readonly (number | undefined)[]): Set<number> {
  const tails: number[] = [];
  const before = new Map<number, number>();
  orders.forEach((order, place) => {
    if (order === undefined) return;
    let [low, high] = [0, tails.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (orders[tails[mid]]! < order) low = mid + 1;
      else high = mid;
    }
    if (low) before.set(place, tails[low - 1]);
    tails[low] = place;
  });
  const kept = new Set<number>();
  for (let place = tails.at(-1); place !== undefined; place = before.get(place)) kept.add(place);
  return kept;
}

/* The nodes of a tree a person changed, with the orders they had before where they keep their place among their
   siblings, and new ones between those where they do not. A node without an id, as one a person just added, gets one:
   the id of a node that was there before, under the same node and with the same text and gone otherwise, or a new
   one. A node that has an id another node of the tree has already gets a new one. */
export function nodesOf(tree: MindTree, before?: MindShared): MindShared {
  const was = new Map((before?.objects ?? []).map(object => [object.id, object]));
  const taken = new Set<string>();
  /* the ids of the tree, so that one that is gone otherwise is known */
  const named = new Set<string>();
  const nameAll = (node: MindTreeNode): void => {
    if (node.id) named.add(node.id);
    for (const child of node.children ?? []) nameAll(child);
  };
  nameAll(tree.root);
  const unclaimed = (before?.objects ?? []).filter(object => !named.has(object.id));
  const idOf = (node: MindTreeNode, parent: string): string => {
    if (node.id && ID.test(node.id) && !taken.has(node.id)) return node.id;
    const same = unclaimed.findIndex(
      object => object.parent === parent && object.text === node.text && !taken.has(object.id),
    );
    if (same >= 0) return unclaimed.splice(same, 1)[0].id;
    let id = newNodeId();
    while (taken.has(id) || was.has(id)) id = newNodeId();
    return id;
  };
  const objects: MindObject[] = [];
  const add = (node: MindTreeNode, id: string, parent: string, order: number): void => {
    taken.add(id);
    objects.push({
      id,
      parent,
      order,
      text: node.text,
      ...(node.note !== undefined ? { note: node.note } : {}),
      ...(node.link !== undefined ? { link: node.link } : {}),
      ...(node.colour !== undefined ? { colour: node.colour } : {}),
      ...(node.folded ? { folded: true as const } : {}),
    });
    const children = node.children ?? [];
    const ids = children.map(child => idOf(child, id));
    const orders = ids.map(child => (was.get(child)?.parent === id ? was.get(child)!.order : undefined));
    const kept = keeping(orders);
    const placed = ordersFor(orders, kept);
    children.forEach((child, place) => add(child, ids[place], id, placed[place]));
  };
  const rootId = idOf(tree.root, '');
  const root = was.get(rootId);
  add(tree.root, rootId, '', root?.parent === '' ? root.order : 0);
  return { objects };
}

/* the orders of a row of siblings: those kept as they were, and the others evenly between the kept ones around them */
function ordersFor(orders: readonly (number | undefined)[], kept: ReadonlySet<number>): number[] {
  const placed: number[] = [];
  let place = 0;
  while (place < orders.length) {
    if (kept.has(place)) {
      placed.push(orders[place]!);
      place++;
      continue;
    }
    let end = place;
    while (end < orders.length && !kept.has(end)) end++;
    const low = place ? placed[place - 1] : undefined;
    const high = end < orders.length ? orders[end] : undefined;
    const count = end - place;
    for (let one = 1; one <= count; one++)
      placed.push(
        low !== undefined && high !== undefined
          ? low + ((high - low) * one) / (count + 1)
          : low !== undefined
            ? low + one
            : high !== undefined
              ? high - (count + 1 - one)
              : one - 1,
      );
    place = end;
  }
  return placed;
}

/* whether a tree has a node without an id, or two of one id, which a collaboration gives one before it shares it */
export function needsIds(tree: MindTree): boolean {
  const seen = new Set<string>();
  const lacks = (node: MindTreeNode): boolean => {
    if (!node.id || !ID.test(node.id) || seen.has(node.id)) return true;
    seen.add(node.id);
    return (node.children ?? []).some(lacks);
  };
  return lacks(tree.root);
}
