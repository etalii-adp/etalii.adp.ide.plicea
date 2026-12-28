/* What a person does to the nodes of a mind map, with its keys, its context menu and the pointer: each changes a
   document and answers the node to mark afterwards, by its path (the places of the branches from the central topic
   down, with dots between them: "r", "r.0", "r.0.2"). Nothing here draws. */
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { MindMapDocument, MindNode, MindNote, TextMode } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { leading, nth, present } from '../../../../../core/platform/present';

/* A new id of a node: a ShortGuid, as every id (src/core/platform/ids.ts), as a new mind map's nodes get (disk/starter.ts). Every
   node has one from when it is made, by which the changes of several people are told apart while the mind map is
   shared (spec 102). Made here rather than by the kit, so that the service, whose agent changes a mind map as a
   person does, reads nothing of a page. */
export const newNodeId = newShortGuid;

/* the node a path names */
export function nodeAt<T extends MindMapDocument | DeepReadonly<MindMapDocument>>(
  doc: T,
  path: string,
): (T extends MindMapDocument ? MindNode : DeepReadonly<MindNode>) | undefined {
  /* a note is marked as n: and its id (notes.tsx), and is no node */
  if (path.startsWith('n:')) {
    return undefined;
  }
  let node: DeepReadonly<MindNode> | undefined = doc.root;
  for (const place of path.split('.').slice(1)) {
    node = node?.children?.[Number(place)];
  }
  return node as (T extends MindMapDocument ? MindNode : DeepReadonly<MindNode>) | undefined;
}
/* the path of the node of an id, where the mind map has one */
export function pathOf(doc: DeepReadonly<MindMapDocument>, id: string): string | undefined {
  const find = (node: DeepReadonly<MindNode>, path: string): string | undefined => {
    if (node.id === id) {
      return path;
    }
    for (const [place, child] of (node.children ?? []).entries()) {
      const found = find(child, `${path}.${place}`);
      if (found) {
        return found;
      }
    }
    return undefined;
  };
  return find(doc.root, 'r');
}
/* the path of the node a node is under, and its place among its siblings; the central topic is under none */
export const parentOf = (path: string): string => path.split('.').slice(0, -1).join('.');
export const placeOf = (path: string): number => Number(path.split('.').pop());

/* a branch under a node, after its last one; a folded node is unfolded to show it */
export function addChild(doc: MindMapDocument, path: string, text = 'New branch'): string {
  const under = nodeAt(doc, path) ?? doc.root;
  const at = nodeAt(doc, path) ? path : 'r';
  under.children ??= [];
  delete under.folded;
  return `${at}.${under.children.push({ id: newNodeId(), text }) - 1}`;
}
/* a branch right after a node, under the same node; the central topic has no siblings, and gets a branch instead */
export function addSibling(doc: MindMapDocument, path: string, text = 'New branch'): string {
  const parent = nodeAt(doc, parentOf(path));
  if (path === 'r' || !parent?.children) {
    return addChild(doc, 'r', text);
  }
  const at = placeOf(path) + 1;
  parent.children.splice(at, 0, { id: newNodeId(), text });
  return `${parentOf(path)}.${at}`;
}
/* Takes a node away with everything under it, and answers the node to mark then: the one after it, the one before it
   where it was the last, and the node it was under where it was the only one. The central topic stays. */
export function remove(doc: MindMapDocument, path: string): string {
  const parent = nodeAt(doc, parentOf(path));
  if (path === 'r' || !parent?.children) {
    return path;
  }
  const at = placeOf(path);
  parent.children.splice(at, 1);
  if (!parent.children.length) {
    delete parent.children;
    return parentOf(path);
  }
  return `${parentOf(path)}.${Math.min(at, parent.children.length - 1)}`;
}
/* Moves a node to another place among its siblings, with everything under it, and answers its path there. A place
   beyond the first or the last is the first or the last. */
export function moveTo(doc: MindMapDocument, path: string, to: number): string {
  const parent = nodeAt(doc, parentOf(path));
  if (path === 'r' || !parent?.children) {
    return path;
  }
  const from = placeOf(path);
  const place = Math.max(0, Math.min(parent.children.length - 1, to));
  const [node] = leading(parent.children.splice(from, 1), 1);
  parent.children.splice(place, 0, node);
  return `${parentOf(path)}.${place}`;
}
/* Why a node cannot go under another, or nothing where it can: the central topic goes under none, and a node goes
   under none of its own branches, nor under itself. Under the node it is under already it can go: it then comes last. */
export function whyNotUnder(doc: DeepReadonly<MindMapDocument>, path: string, under: string): string | null {
  if (path === 'r') {
    return 'The central topic is under no node.';
  }
  if (!nodeAt(doc, path) || !nodeAt(doc, under)) {
    return 'There is no such node.';
  }
  if (under === path) {
    return 'A node cannot go under itself.';
  }
  if (under.startsWith(`${path}.`)) {
    return 'A node cannot go under one of its own branches.';
  }
  return null;
}
/* the path of a node of a document, found as itself */
function pathOfNode(doc: MindMapDocument, wanted: MindNode): string | undefined {
  const find = (node: MindNode, path: string): string | undefined => {
    if (node === wanted) {
      return path;
    }
    for (const [place, child] of (node.children ?? []).entries()) {
      const found = find(child, `${path}.${place}`);
      if (found) {
        return found;
      }
    }
    return undefined;
  };
  return find(doc.root, 'r');
}
/* Moves a node, with everything under it, under another node: at a place among that node's branches, or after its last
   one where none is given (a place beyond the first or the last is the first or the last). The node it goes under is
   unfolded to show it. Answers its path there; where it cannot go there (whyNotUnder), nothing changes and its path is
   answered as it was. The node keeps its id, so that a mind map that is shared moves that one node to another parent. */
export function moveUnder(doc: MindMapDocument, path: string, under: string, place?: number): string {
  if (whyNotUnder(doc, path, under)) {
    return path;
  }
  const target = present(nodeAt(doc, under), 'nodeAt(doc, under)');
  const parent = present(nodeAt(doc, parentOf(path)), 'nodeAt(doc, parentOf(path))');
  const [node] = leading(present(parent.children, 'parent.children').splice(placeOf(path), 1), 1);
  if (!present(parent.children, 'parent.children').length) {
    delete parent.children;
  }
  target.children ??= [];
  delete target.folded;
  const at = Math.max(0, Math.min(target.children.length, place ?? target.children.length));
  target.children.splice(at, 0, node);
  return pathOfNode(doc, node) ?? path;
}
/* Whether a node can go in or out, by the keys of the side it is drawn on: in is under the sibling before it, after that
   one's last branch; out is under the node its own node is under, right after its own. Why not, or nothing where it
   can. */
export function whyNotIn(_doc: DeepReadonly<MindMapDocument>, path: string): string | null {
  if (path === 'r') {
    return 'The central topic is under no node.';
  }
  return placeOf(path) === 0 ? 'No branch comes before it to go under.' : null;
}
/* Why a node cannot move out from under its parent, or nothing where it can. */
export function whyNotOut(_doc: DeepReadonly<MindMapDocument>, path: string): string | null {
  if (path === 'r') {
    return 'The central topic is under no node.';
  }
  return parentOf(path) === 'r' ? 'It is a main branch: it is under the central topic already.' : null;
}
/* a node moved under the sibling before it, as its last branch; answers its path there */
export function moveIn(doc: MindMapDocument, path: string): string {
  if (whyNotIn(doc, path)) {
    return path;
  }
  return moveUnder(doc, path, `${parentOf(path)}.${placeOf(path) - 1}`);
}
/* a node moved out, under the node its own node is under, right after its own; answers its path there */
export function moveOut(doc: MindMapDocument, path: string): string {
  if (whyNotOut(doc, path)) {
    return path;
  }
  const parent = parentOf(path);
  return moveUnder(doc, path, parentOf(parent), placeOf(parent) + 1);
}
/* The nodes a node can go under, for a menu that offers them: every node of the mind map in the order it is read, but
   the node itself, its own branches and the node it is under already, each with how deep it is. */
export function placesFor(
  doc: DeepReadonly<MindMapDocument>,
  path: string,
): Array<{ path: string; text: string; depth: number }> {
  const places: Array<{ path: string; text: string; depth: number }> = [];
  const walk = (node: DeepReadonly<MindNode>, at: string, depth: number): void => {
    if (at === path) {
      return;
    }
    if (at !== parentOf(path)) {
      places.push({ path: at, text: node.text, depth });
    }
    (node.children ?? []).forEach((child, place) => {
      walk(child, `${at}.${place}`, depth + 1);
    });
  };
  walk(doc.root, 'r', 0);
  return places;
}
/* folds a node that has branches, or unfolds it */
export function toggleFold(doc: MindMapDocument, path: string): string {
  const node = nodeAt(doc, path);
  if (!node?.children?.length) {
    return path;
  }
  if (node.folded) {
    delete node.folded;
  } else {
    node.folded = true;
  }
  return path;
}
/* folds or unfolds every node that has branches, but the central topic */
export function foldAll(doc: MindMapDocument, folded: boolean): void {
  const each = (node: MindNode): void => {
    for (const child of node.children ?? []) {
      if (child.children?.length) {
        if (folded) {
          child.folded = true;
        } else {
          delete child.folded;
        }
      }
      each(child);
    }
  };
  each(doc.root);
}
/* the document as it is while a node is dragged to another place among its siblings, so that it shows there at once */
export function movedCopy(doc: DeepReadonly<MindMapDocument>, path: string, to: number): DeepReadonly<MindMapDocument> {
  const copy = structuredClone(doc) as MindMapDocument;
  moveTo(copy, path, to);
  return copy;
}

/* the colours the main branches get, by turns, which are the palette a person picks a node's colour from */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'red', 'yellow'] as const;
/* a colour that is a value and not one of the palette */
export const COLOUR_VALUE = /^#[0-9a-f]{6}$/i;
/* a colour as a style has it: one of the palette in the colour the theme that shows has for it, or its value */
export const colourCss = (colour: string): string => (COLOUR_VALUE.test(colour) ? colour : `var(--${colour})`);
/* The colour a node has without one of its own: a main branch its colour by turns, any other node the colour of the
   node it is under. The central topic has none. */
export function inherited(doc: DeepReadonly<MindMapDocument>, path: string): string {
  const places = path.split('.').slice(1).map(Number);
  if (!places.length) {
    return '';
  }
  let colour: string = nth(COLOURS, nth(places, 0) % COLOURS.length);
  let node: DeepReadonly<MindNode> | undefined = doc.root;
  for (const [depth, place] of places.entries()) {
    node = node?.children?.[place];
    if (depth < places.length - 1 && node?.colour) {
      colour = node.colour;
    }
  }
  return colour;
}

/* ---- text modes ---------------------------------------------------------------------------------------------------- */

/* the text modes, in the order a menu offers them, with what each is called */
export const TEXT_MODES = ['compact', 'expanded', 'multiline'] as const satisfies readonly TextMode[];
export const MODE_LABELS: Readonly<Record<TextMode, string>> = {
  compact: 'Compact',
  expanded: 'Expanded',
  multiline: 'Multi-line',
};
export const isTextMode = (value: unknown): value is TextMode =>
  typeof value === 'string' && (TEXT_MODES as readonly string[]).includes(value);
/* the mode of the map, which a node without one of its own shows in */
export const mapMode = (doc: DeepReadonly<MindMapDocument>): TextMode => doc.mode ?? 'compact';
/* the mode a node shows in: its own, or the map's */
export const modeOf = (doc: DeepReadonly<MindMapDocument>, path: string): TextMode =>
  nodeAt(doc, path)?.mode ?? mapMode(doc);
/* gives a node a mode of its own, or none, so that it shows in the map's; answers its path */
export function setMode(doc: MindMapDocument, path: string, mode: TextMode | undefined): string {
  const node = nodeAt(doc, path);
  if (!node) {
    return path;
  }
  if (mode) {
    node.mode = mode;
  } else {
    delete node.mode;
  }
  return path;
}
/* gives the map a mode, which its nodes without one of their own show in; compact is kept as none */
export function setMapMode(doc: MindMapDocument, mode: TextMode): void {
  if (mode === 'compact') {
    delete doc.mode;
  } else {
    doc.mode = mode;
  }
}

/* ---- notes --------------------------------------------------------------------------------------------------------- */

/* the colours a note can have, the first the one a new note gets, as a note on a canvas has them */
export const NOTE_COLOURS = ['yellow', 'green', 'teal', 'blue', 'purple', 'red', 'orange'] as const;
/* how small and how large a note can be, how large a new one is, and how long its text, as a note on a canvas */
export const NOTE_SIZE = { least: { width: 120, height: 72 }, most: 1200, fresh: { width: 220, height: 150 } } as const;
export const NOTE_LONGEST = 20000;
/* a note's size within what a note can have, in whole numbers */
export const noteSized = (width: number, height: number): { width: number; height: number } => ({
  width: Math.round(Math.min(NOTE_SIZE.most, Math.max(NOTE_SIZE.least.width, width))),
  height: Math.round(Math.min(NOTE_SIZE.most, Math.max(NOTE_SIZE.least.height, height))),
});
/* the note of an id */
export const noteOf = <T extends MindMapDocument | DeepReadonly<MindMapDocument>>(
  doc: T,
  id: string,
): (T extends MindMapDocument ? MindNote : DeepReadonly<MindNote>) | undefined =>
  doc.notes?.find(note => note.id === id);
/* Adds a note where its top left corner is, from the middle of the central topic, and answers its id. */
export function addNote(
  doc: MindMapDocument,
  at: { x: number; y: number },
  made: {
    text?: string;
    colour?: string;
    author?: string;
    width?: number | undefined;
    height?: number | undefined;
    addedAt?: Date;
  } = {},
): string {
  const id = newShortGuid();
  doc.notes ??= [];
  doc.notes.push({
    id,
    text: made.text ?? '',
    colour: made.colour ?? NOTE_COLOURS[0],
    x: Math.round(at.x),
    y: Math.round(at.y),
    ...noteSized(made.width ?? NOTE_SIZE.fresh.width, made.height ?? NOTE_SIZE.fresh.height),
    ...(made.author ? { author: made.author } : {}),
    addedAt: (made.addedAt ?? new Date()).toISOString(),
  });
  return id;
}
/* changes what is given of a note: its text, colour, place or size */
export function changeNote(
  doc: MindMapDocument,
  id: string,
  what: { text?: string; colour?: string; x?: number; y?: number; width?: number; height?: number },
): void {
  const note = noteOf(doc, id);
  if (!note) {
    return;
  }
  if (what.text !== undefined) {
    note.text = what.text.replace(/\r\n?/g, '\n');
  }
  if (what.colour !== undefined) {
    note.colour = what.colour;
  }
  if (what.x !== undefined) {
    note.x = Math.round(what.x);
  }
  if (what.y !== undefined) {
    note.y = Math.round(what.y);
  }
  if (what.width !== undefined || what.height !== undefined) {
    Object.assign(note, noteSized(what.width ?? note.width, what.height ?? note.height));
  }
}
/* takes a note away */
export function removeNote(doc: MindMapDocument, id: string): void {
  if (!doc.notes) {
    return;
  }
  doc.notes = doc.notes.filter(note => note.id !== id);
  if (!doc.notes.length) {
    delete doc.notes;
  }
}
