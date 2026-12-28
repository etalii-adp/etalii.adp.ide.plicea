/* What a person does to a dependency graph, with the Toolbox, the Properties, the keys, the context menus and the
   pointer, as ADP's dependency graph does it (etalii.adp definitions/diagrams/dependency-graph.md, sections 4 and 5):
   each changes a document and answers the element to mark afterwards ("n.2" a node, "d.0" a dependency, "" nothing).
   A node and a dependency get an id when they are made, by which a dependency names its nodes and the changes of
   several people are told apart while the graph is shared (spec 102). The agent changes a graph with these as a person
   does, so nothing here reads a page. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import type { DependencyDocument, DependencyRelation, DependencyState, EarlierDependencyDocument } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nth, present } from '../../../../../core/platform/present';
import { fieldsOf } from '../../../../../core/platform/fields';

/* How a graph is drawn, as every ADP host draws it: a row is 60 high, a node 160 by 36 with its top left corner at (x,
   row × 60), which leaves 24 between rows; a node added to the right of another is 240 further. */
export const ROW = 60;
export const BOX = { width: 160, height: 36 } as const;
export const STEP = 240;
/* what a node is called that a person did not name */
export const NEW_NODE = 'New node';

/* what each state is called, and its colour, in the order the Properties offer them */
export const STATES: Record<DependencyState, { label: string; colour: string }> = {
  todo: { label: 'To do', colour: 'muted' },
  doing: { label: 'In progress', colour: 'blue' },
  blocked: { label: 'Blocked', colour: 'red' },
  done: { label: 'Done', colour: 'green' },
};

/* A new id of a node or a dependency: a ShortGuid, as every id (src/core/platform/ids.ts). */
export const newDependencyId = newShortGuid;
/* an id that no node nor dependency of a graph has */
export function freeId(doc: DeepReadonly<DependencyDocument>): string {
  const taken = new Set([...doc.elements.map(node => node.id), ...doc.relations.map(relation => relation.id)]);
  let id = newDependencyId();
  while (taken.has(id)) {
    id = newDependencyId();
  }
  return id;
}

/* The row a height is on: y / 60 rounded to the nearest whole number, halves away from 0, and never -0, as every row
   canvas of ADP rounds it. */
export function rowAt(y: number): number {
  const rows = y / ROW;
  const row = Math.sign(rows) * Math.round(Math.abs(rows));
  return row === 0 ? 0 : row;
}

/* the place of the node of an id: the first that has it, as ADP looks an id up; -1 where none has */
export const nodeOf = (doc: DeepReadonly<DependencyDocument>, id: string): number =>
  doc.elements.findIndex(node => node.id === id);
/* the dependencies from or to the node at a place, by their places */
export function attached(doc: DeepReadonly<DependencyDocument>, at: number): number[] {
  const id = doc.elements[at]?.id;
  if (id === undefined || nodeOf(doc, id) !== at) {
    return [];
  }
  return doc.relations.flatMap((relation, place) => (relation.from === id || relation.to === id ? [place] : []));
}

/* A new node, called label, with its left edge at x on a row; answers it as the element to mark. */
export function addNode(doc: DependencyDocument, x: number, row: number, label = NEW_NODE): string {
  return `n.${doc.elements.push({ id: freeId(doc), label: label || NEW_NODE, x: Math.round(x * 10) / 10, row }) - 1}`;
}
/* a node dropped from the Toolbox, or added at a point of the canvas: its left edge at the point, on the row nearest it */
export const addNodeAt = (doc: DependencyDocument, at: Point, label = NEW_NODE): string =>
  addNode(doc, at.x, rowAt(at.y), label);
/* Tab: a node 240 to the right of one, on its row; Enter: one at its x a row further down */
export function addRight(doc: DependencyDocument, at: number): string {
  const node = doc.elements[at];
  return node ? addNode(doc, node.x + STEP, node.row) : addNode(doc, 0, 0);
}
/* Adds a node under the one at a place, or at the start where there is none, and says its id. */
export function addBelow(doc: DependencyDocument, at: number): string {
  const node = doc.elements[at];
  return node ? addNode(doc, node.x, node.row + 1) : addNode(doc, 0, 0);
}
/* where a node goes that is added with no place: 240 to the right of the one marked, and otherwise under every node */
export function placeForNew(doc: DeepReadonly<DependencyDocument>, picked?: number): { x: number; row: number } {
  const node = picked === undefined ? undefined : doc.elements[picked];
  if (node) {
    return { x: node.x + STEP, row: node.row };
  }
  return doc.elements.length ? { x: 0, row: Math.max(...doc.elements.map(one => one.row)) + 1 } : { x: 0, row: 0 };
}

/* Why a dependency from one node to another cannot be, as ADP refuses it; nothing where it can. */
export function whyNotDependency(doc: DeepReadonly<DependencyDocument>, from: string, to: string): string | null {
  if (from === to) {
    return 'A node cannot depend on itself.';
  }
  if (nodeOf(doc, from) < 0 || nodeOf(doc, to) < 0) {
    return 'Both ends of a dependency must be nodes of this graph.';
  }
  return null;
}
/* Makes the dependency of one node on another, by their places, and answers it as the element to mark: the one there
   is already where those two have one. */
export function addDependency(doc: DependencyDocument, from: number, to: number, label?: string): string {
  const [one, other] = [doc.elements[from]?.id, doc.elements[to]?.id];
  if (one === undefined || other === undefined || whyNotDependency(doc, one, other)) {
    return '';
  }
  const found = doc.relations.findIndex(relation => relation.from === one && relation.to === other);
  if (found >= 0) {
    return `d.${found}`;
  }
  const relation: DependencyRelation = { id: freeId(doc), from: one, to: other, ...(label ? { label } : {}) };
  return `d.${doc.relations.push(relation) - 1}`;
}
/* A drag from a node's anchor that was let go on the empty canvas: a new node there, its left edge at the point and on
   the row nearest it, and the dependency, as one change. From the right anchor the new node is what the dragged one
   depends on; from the left anchor it depends on the dragged one. Answers the new node. */
export function addDependencyToNew(doc: DependencyDocument, at: number, right: boolean, point: Point): string {
  if (!doc.elements[at]) {
    return '';
  }
  const made = addNodeAt(doc, point);
  const place = Number(made.slice(2));
  addDependency(doc, right ? at : place, right ? place : at);
  return made;
}

/* Takes a node away with every dependency to or from it; the others' places after it move up. */
export function removeNode(doc: DependencyDocument, at: number): void {
  const going = new Set(attached(doc, at));
  if (!doc.elements[at]) {
    return;
  }
  doc.elements.splice(at, 1);
  doc.relations = doc.relations.filter((_, place) => !going.has(place));
}
/* Takes several elements away at once: the dependencies first, then the nodes with theirs, each from the last place to
   the first so that the places of the others stay what they named. */
export function removeElements(doc: DependencyDocument, elements: readonly string[]): string {
  const places = (what: string): number[] =>
    elements
      .filter(element => element.startsWith(what + '.'))
      .map(element => Number(element.slice(2)))
      .sort((a, b) => b - a);
  const nodes = places('n').map(at => doc.elements[at]?.id);
  for (const at of places('d')) {
    doc.relations.splice(at, 1);
  }
  for (const id of nodes) {
    const at = id === undefined ? -1 : nodeOf(doc, id);
    if (at >= 0) {
      removeNode(doc, at);
    }
  }
  return '';
}
/* moves a node by as far as it was dragged: freely across, and onto the row nearest to where it went */
export function moveNode(doc: DependencyDocument, at: number, dx: number, dy: number): void {
  const node = doc.elements[at];
  if (!node) {
    return;
  }
  node.x = Math.round((node.x + dx) * 10) / 10;
  node.row = rowAt(node.row * ROW + dy);
}
/* Leads a dependency from or to another node: its end (to or from) is that node now. Answers it, or what refuses it. */
export function reconnect(doc: DependencyDocument, place: number, end: 'from' | 'to', node: number): string {
  const relation = doc.relations[place];
  const id = doc.elements[node]?.id;
  if (!relation || id === undefined) {
    return '';
  }
  const [from, to] = end === 'from' ? [id, relation.to] : [relation.from, id];
  if (whyNotDependency(doc, from, to)) {
    return `d.${place}`;
  }
  relation.from = from;
  relation.to = to;
  return `d.${place}`;
}
/* turns a dependency round: what depended, is depended on */
export function turn(doc: DependencyDocument, place: number): string {
  const relation = doc.relations[place];
  if (relation) {
    [relation.from, relation.to] = [relation.to, relation.from];
  }
  return `d.${place}`;
}
/* a node's label, or a dependency's, typed in; an empty one is "New node" for a node and none for a dependency */
export function relabel(doc: DependencyDocument, element: string, text: string): void {
  const [what, place] = element.split('.');
  const label = text.trim();
  if (what === 'n' && doc.elements[Number(place)]) {
    nth(doc.elements, Number(place)).label = label || NEW_NODE;
  }
  if (what === 'd' && doc.relations[Number(place)]) {
    if (label) {
      nth(doc.relations, Number(place)).label = label;
    } else {
      delete nth(doc.relations, Number(place)).label;
    }
  }
}

/* every element of a graph, as Select All selects it */
export const elementsOf = (doc: DeepReadonly<DependencyDocument>): string[] => [
  ...doc.elements.map((_, at) => `n.${at}`),
  ...doc.relations.map((_, at) => `d.${at}`),
];
/* the id of a node or dependency an element names, as a collaboration knows it, and the element of an id */
export function idOfElement(doc: DeepReadonly<DependencyDocument>, element: string): string | undefined {
  const [what, place] = element.split('.');
  return what === 'n' ? doc.elements[Number(place)]?.id : what === 'd' ? doc.relations[Number(place)]?.id : undefined;
}
/* The element of the drawing an id is of, a node or a relation, or nothing where there is none. */
export function elementOfId(doc: DeepReadonly<DependencyDocument>, id: string): string | undefined {
  const node = nodeOf(doc, id);
  if (node >= 0) {
    return `n.${node}`;
  }
  const relation = doc.relations.findIndex(one => one.id === id);
  return relation >= 0 ? `d.${relation}` : undefined;
}

/* What is wrong with a graph, as ADP's dependency graph finds it (section 3): each a warning at its element, as the
   rest of the graph still draws. First every node or dependency with no id or one held before, nodes before
   dependencies; then for each dependency an end that names no node, and a dependency of a node on itself. */
export interface Finding {
  code: string;
  element: string;
  message: string;
}
/* The findings of a dependency graph: ids that are missing or twice, and relations that lead nowhere. */
export function findingsOf(doc: DeepReadonly<DependencyDocument>): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const ided = (id: string, element: string, missing: string): void => {
    if (!id) {
      findings.push({ code: 'dependencies.missing-id', element, message: missing });
    } else if (seen.has(id)) {
      findings.push({
        code: 'dependencies.duplicate-id',
        element,
        message: `The id '${id}' is declared more than once, which makes every reference to it ambiguous.`,
      });
    } else {
      seen.add(id);
    }
  };
  doc.elements.forEach((node, at) => {
    ided(node.id, `n.${at}`, `'${node.label}' has no id, so nothing can select, connect or edit it.`);
  });
  doc.relations.forEach((relation, at) => {
    ided(relation.id, `d.${at}`, 'A dependency has no id, so nothing can select, connect or edit it.');
  });
  doc.relations.forEach((relation, at) => {
    for (const end of [relation.from, relation.to]) {
      if (end && nodeOf(doc, end) < 0) {
        findings.push({
          code: 'dependencies.dangling-relation',
          element: `d.${at}`,
          message: `A dependency names '${end}', and no node with that id is in this graph.`,
        });
      }
    }
    if (relation.from && relation.from === relation.to) {
      findings.push({
        code: 'dependencies.self-dependency',
        element: `d.${at}`,
        message: `'${relation.from}' is declared to depend on itself, which says nothing about what needs what.`,
      });
    }
  });
  return findings;
}

/* ---- a graph from before ------------------------------------------------------------------------------------------ */

export const isEarlier = (value: unknown): value is EarlierDependencyDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as EarlierDependencyDocument).nodes) &&
  !Array.isArray((value as DependencyDocument).elements);

/* The graph of now that a graph from before is: each node with an id, on a row of the column of how many steps of what
   it needs are behind it, what it depends on to its right; what each needs a dependency of it on that. */
export function fromEarlier(earlier: DeepReadonly<EarlierDependencyDocument>): DependencyDocument {
  const nodes = earlier.nodes;
  const needs = (node: number): number[] =>
    earlier.edges.filter(edge => edge[0] === node && nodes[edge[1]]).map(edge => edge[1]);
  const depth = new Map<number, number>();
  const deep = (node: number, seen: number[]): number => {
    const known = depth.get(node);
    if (known !== undefined) {
      return known;
    }
    if (seen.includes(node)) {
      return 0;
    }
    const under = needs(node);
    const at = under.length ? Math.max(...under.map(other => deep(other, [...seen, node]))) + 1 : 0;
    depth.set(node, at);
    return at;
  };
  const depths = nodes.map((_, node) => deep(node, []));
  const most = Math.max(0, ...depths);
  /* the nodes of each column are in the middle of the rows the fullest column takes */
  const counts = depths.reduce(
    (count, depth) => count.set(depth, (count.get(depth) ?? 0) + 1),
    new Map<number, number>(),
  );
  const fullest = Math.max(0, ...counts.values());
  const rows = new Map<number, number>();
  const doc: DependencyDocument = { elements: [], relations: [] };
  nodes.forEach((node, at) => {
    const column = most - nth(depths, at);
    const row =
      rows.get(column) ?? Math.floor((fullest - present(counts.get(nth(depths, at)), 'counts.get(depths[at])')) / 2);
    rows.set(column, row + 1);
    doc.elements.push({
      id: freeId(doc),
      label: node.name,
      x: column * STEP,
      row,
      ...(node.link !== undefined ? { link: node.link } : {}),
      ...(node.state !== undefined ? { state: node.state } : {}),
      ...(node.owner !== undefined ? { owner: node.owner } : {}),
    });
  });
  for (const [node, need] of earlier.edges) {
    if (doc.elements[node] && doc.elements[need]) {
      doc.relations.push({ id: freeId(doc), from: doc.elements[node].id, to: doc.elements[need].id });
    }
  }
  return doc;
}
/* a document as the tool reads it: one of now as it is, one from before as the one of now it is */
export const current = (doc: unknown): DependencyDocument =>
  isEarlier(doc) ? fromEarlier(doc) : (doc as DependencyDocument);
/* Makes a document that is one from before into the one of now, in place, so that a change of it is a change of the
   graph of now. */
export function upgrade(doc: DependencyDocument | EarlierDependencyDocument): DependencyDocument {
  if (!isEarlier(doc)) {
    return doc;
  }
  const now = fromEarlier(doc);
  const held = fieldsOf(doc);
  delete held.nodes;
  delete held.edges;
  return Object.assign(held, now) as DependencyDocument;
}
