/* A mind map as a shared document (spec 102, applied to the mind map): its nodes, each an object of its own with the
   id of the node it is under and its order among its siblings, so that a change is the nodes it adds, changes or
   takes away, and two participants that change two nodes at once change two objects. A node's order is a number: a
   node that is added or moved gets one between those of the nodes it comes between, and every other node keeps its
   own, so that two nodes moved at once among the same siblings each go where they were put. The tree a mind map is
   written as is made from the nodes, and the nodes from the tree, keeping the orders the nodes had. A node keeps its id
   in the file (`id`), which is how the nodes are known again in the tree a person changed. A node's text mode goes
   with it. Each note of the map is an object of its own too, so that two people move or type in two notes at once, and
   the map's own text mode is one object, by the id _map. Nothing here draws. */
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { nth, present } from '../../../../../../core/platform/present';
import { knownAs } from '../../../../../../core/platform/fields';
import { spelledNow } from '../../../../../../core/platform/texts/former-keys';

/* a node of a mind map as its file holds it, as the mind map's own tool has it */
export interface MindTreeNode {
  id?: string;
  text: string;
  note?: string | undefined;
  link?: string | undefined;
  color?: string | undefined;
  folded?: boolean;
  mode?: TextMode;
  children?: MindTreeNode[];
}
/* a note of a mind map as its file holds it */
export interface MindTreeNote {
  id: string;
  text: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  author?: string;
  addedAt?: string;
}
export interface MindTree {
  root: MindTreeNode;
  mode?: TextMode;
  notes?: MindTreeNote[];
}
type TextMode = 'compact' | 'expanded' | 'multiline';
const MODES: readonly string[] = ['compact', 'expanded', 'multiline'];

/* a node as a shared object: under parent ('' for the central topic), at order among its siblings */
export interface MindObject {
  id: string;
  parent: string;
  order: number;
  text: string;
  note?: string;
  link?: string;
  color?: string;
  folded?: true;
  mode?: TextMode;
}
/* a note as a shared object */
export interface MindNoteObject extends MindTreeNote {
  kind: 'note';
}
/* the map's own text mode, as the one object of its id */
export interface MindMapObject {
  id: typeof MAP_ID;
  kind: 'map';
  mode: TextMode;
}
export const MAP_ID = '_map';
export type MindShared = Shared<MindObject | MindNoteObject | MindMapObject>;
export const isNode = (object: MindObject | MindNoteObject | MindMapObject): object is MindObject =>
  !('kind' in object);

/* an id a node may have: what an id of the protocol may be, of letters, digits, - and _ */
export const ID = /^[A-Za-z0-9_-]{1,64}$/;
/* a new id of a node: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newNodeId = newShortGuid;

const MOST_TEXT = 100_000;
const KEYS = new Set(['id', 'parent', 'order', 'text', 'note', 'link', 'color', 'folded', 'mode']);
const NOTE_KEYS = new Set(['id', 'kind', 'text', 'color', 'x', 'y', 'width', 'height', 'author', 'addedAt']);
const optional = (value: unknown): boolean =>
  value === undefined || (typeof value === 'string' && value.length <= MOST_TEXT);

/* a node, a note or the map as one line: its members in one order, so that the same object is the same line */
export function lineOfNode(object: MindObject | MindNoteObject | MindMapObject): string {
  if (!isNode(object)) {
    return object.kind === 'map'
      ? JSON.stringify({ id: object.id, kind: 'map', mode: object.mode })
      : JSON.stringify({
          id: object.id,
          kind: 'note',
          text: object.text,
          color: object.color,
          x: object.x,
          y: object.y,
          width: object.width,
          height: object.height,
          ...(object.author !== undefined ? { author: object.author } : {}),
          ...(object.addedAt !== undefined ? { addedAt: object.addedAt } : {}),
        });
  }
  const node = object;
  return JSON.stringify({
    id: node.id,
    parent: node.parent,
    order: node.order,
    text: node.text,
    ...(node.note !== undefined ? { note: node.note } : {}),
    ...(node.link !== undefined ? { link: node.link } : {}),
    ...(node.color !== undefined ? { color: node.color } : {}),
    ...(node.folded ? { folded: true } : {}),
    ...(node.mode !== undefined ? { mode: node.mode } : {}),
  });
}
const finite = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);
/* the note or the map a line holds, where it is one a mind map can hold */
function otherOfLine(object: Record<string, unknown>): MindNoteObject | MindMapObject | undefined {
  if (object.kind === 'map') {
    return Object.keys(object).length === 3 && object.id === MAP_ID && MODES.includes(object.mode as string)
      ? knownAs<MindMapObject>(object)
      : undefined;
  }
  if (object.kind !== 'note' || Object.keys(object).some(key => !NOTE_KEYS.has(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string' || !ID.test(object.id) || object.id === MAP_ID) {
    return undefined;
  }
  if (typeof object.text !== 'string' || object.text.length > MOST_TEXT) {
    return undefined;
  }
  if (typeof object.color !== 'string' || object.color.length > 64) {
    return undefined;
  }
  if (![object.x, object.y, object.width, object.height].every(finite)) {
    return undefined;
  }
  if (!optional(object.author) || !optional(object.addedAt)) {
    return undefined;
  }
  return knownAs(object);
}
/* the node, note or map a line holds, where it is one a mind map can hold */
export function nodeOfLine(line: string): MindObject | MindNoteObject | MindMapObject | undefined {
  let value: unknown;
  try {
    value = spelledNow(JSON.parse(line));
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const node = value as Record<string, unknown>;
  if ('kind' in node) {
    return otherOfLine(node);
  }
  if (Object.keys(node).some(key => !KEYS.has(key))) {
    return undefined;
  }
  if (node.mode !== undefined && !MODES.includes(node.mode as string)) {
    return undefined;
  }
  if (typeof node.id !== 'string' || !ID.test(node.id)) {
    return undefined;
  }
  if (typeof node.parent !== 'string' || (node.parent !== '' && !ID.test(node.parent))) {
    return undefined;
  }
  if (node.parent === node.id) {
    return undefined;
  }
  if (typeof node.order !== 'number' || !Number.isFinite(node.order)) {
    return undefined;
  }
  if (typeof node.text !== 'string' || node.text.length > MOST_TEXT) {
    return undefined;
  }
  if (!optional(node.note) || !optional(node.link) || !optional(node.color)) {
    return undefined;
  }
  if (node.folded !== undefined && node.folded !== true) {
    return undefined;
  }
  return knownAs(node);
}

/* the nodes under each node, in their order; two of the same order by their ids */
function underEach(objects: readonly MindObject[]): Map<string, MindObject[]> {
  const under = new Map<string, MindObject[]>();
  for (const object of objects) {
    const row = under.get(object.parent) ?? [];
    row.push(object);
    under.set(object.parent, row);
  }
  for (const row of under.values()) {
    row.sort((one, other) => one.order - other.order || (one.id < other.id ? -1 : one.id > other.id ? 1 : 0));
  }
  return under;
}

/* The nodes that are in the mind map: those under its central topic, which is the first node under none. A node whose
   branch was taken away while another added it, or one that is under none besides the central topic, is in it no
   more, at the host and at every guest alike. Two nodes that were each moved under the other at once, by two people,
   are under each other and under nothing else: of such a ring of nodes, the one of the least id goes under the
   central topic, with the others under it as they are, so that no one's nodes are lost, alike everywhere. The notes
   and the map's mode stay as they are. */
export function settledNodes(document: MindShared): MindShared {
  const given = document.objects.filter(isNode);
  const others = document.objects.filter(object => !isNode(object));
  let objects = given;
  let under = underEach(objects);
  const root = under.get('')?.[0];
  if (!root) {
    return { ...document, objects: [] };
  }
  const kept = new Set<string>();
  const keep = (from: MindObject): void => {
    const walk = [from];
    while (walk.length) {
      const node = present(walk.pop(), 'walk.pop()');
      if (kept.has(node.id)) {
        continue;
      }
      kept.add(node.id);
      walk.push(...(under.get(node.id) ?? []));
    }
  };
  keep(root);
  const byId = new Map(objects.map(object => [object.id, object]));
  for (const object of objects) {
    if (kept.has(object.id)) {
      continue;
    }
    /* up from the node, until a node of the map, a node that is gone, or a node met before: a ring */
    const seen: MindObject[] = [];
    let at: MindObject | undefined = object;
    while (at && !kept.has(at.id) && !seen.includes(at)) {
      seen.push(at);
      at = at.parent ? byId.get(at.parent) : undefined;
    }
    if (!at || kept.has(at.id)) {
      continue;
    }
    const ring = seen.slice(seen.indexOf(at));
    const least = ring.reduce((one, other) => (other.id < one.id ? other : one), nth(ring, 0));
    const rescued: MindObject = { ...least, parent: root.id };
    objects = objects.map(one => (one === least ? rescued : one));
    byId.set(least.id, rescued);
    under = underEach(objects);
    keep(rescued);
  }
  return kept.size === given.length && objects === given
    ? document
    : { ...document, objects: [...objects.filter(object => kept.has(object.id)), ...others] };
}

export const MIND_LINES: Lines<MindObject | MindNoteObject | MindMapObject> = {
  lineOf: lineOfNode,
  objectOf: nodeOfLine,
  settled: settledNodes,
};

/* ---- the tree, from the nodes and back --------------------------------------------------------------------------- */

/* the tree of a mind map, made of its nodes; one without a central topic has a new one */
export function treeOf(document: MindShared): MindTree {
  const under = underEach(document.objects.filter(isNode));
  const root = under.get('')?.[0];
  const made = (node: MindObject, seen: Set<string>): MindTreeNode => {
    seen.add(node.id);
    const children = (under.get(node.id) ?? []).filter(child => !seen.has(child.id)).map(child => made(child, seen));
    return {
      id: node.id,
      text: node.text,
      ...(node.note !== undefined ? { note: node.note } : {}),
      ...(node.link !== undefined ? { link: node.link } : {}),
      ...(node.color !== undefined ? { color: node.color } : {}),
      ...(node.folded ? { folded: true } : {}),
      ...(node.mode !== undefined ? { mode: node.mode } : {}),
      ...(children.length ? { children } : {}),
    };
  };
  /* the notes in the order they were added, and two added at once by their ids */
  const notes = document.objects
    .filter((object): object is MindNoteObject => !isNode(object) && object.kind === 'note')
    .map(({ kind: _kind, ...note }) => note)
    .sort(
      (one, other) =>
        (one.addedAt ?? '').localeCompare(other.addedAt ?? '') || (one.id < other.id ? -1 : one.id > other.id ? 1 : 0),
    );
  const map = document.objects.find((object): object is MindMapObject => !isNode(object) && object.kind === 'map');
  return {
    root: root ? made(root, new Set()) : { id: newNodeId(), text: 'Central topic' },
    ...(map && map.mode !== 'compact' ? { mode: map.mode } : {}),
    ...(notes.length ? { notes } : {}),
  };
}
