/* What a person does to the nodes of a mind map, with its keys, its context menu and the pointer: each changes a
   document and answers the node to mark afterwards, by its path (the places of the branches from the central topic
   down, with dots between them: "r", "r.0", "r.0.2"). Nothing here draws. */
import { newShortGuid, type DeepReadonly } from '../../../../client/common/tool/kit';
import type { MindMapDocument, MindNode } from '../tools-document';

/* how many characters the id of a node has */
const NODE_ID_LENGTH = 12;
/* A new id of a node. Every node has one from when it is made, by which the changes of several people are told
   apart while the mind map is shared (spec 102). */
export const newNodeId = (): string => newShortGuid().slice(-NODE_ID_LENGTH);

/* the node a path names */
export function nodeAt<T extends MindMapDocument | DeepReadonly<MindMapDocument>>(
  doc: T,
  path: string,
): (T extends MindMapDocument ? MindNode : DeepReadonly<MindNode>) | undefined {
  let node: DeepReadonly<MindNode> | undefined = doc.root;
  for (const place of path.split('.').slice(1)) node = node?.children?.[Number(place)];
  return node as (T extends MindMapDocument ? MindNode : DeepReadonly<MindNode>) | undefined;
}
/* the path of the node of an id, where the mind map has one */
export function pathOf(doc: DeepReadonly<MindMapDocument>, id: string): string | undefined {
  const find = (node: DeepReadonly<MindNode>, path: string): string | undefined => {
    if (node.id === id) return path;
    for (const [place, child] of (node.children ?? []).entries()) {
      const found = find(child, `${path}.${place}`);
      if (found) return found;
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
  if (path === 'r' || !parent?.children) return addChild(doc, 'r', text);
  const at = placeOf(path) + 1;
  parent.children.splice(at, 0, { id: newNodeId(), text });
  return `${parentOf(path)}.${at}`;
}
/* Takes a node away with everything under it, and answers the node to mark then: the one after it, the one before it
   where it was the last, and the node it was under where it was the only one. The central topic stays. */
export function remove(doc: MindMapDocument, path: string): string {
  const parent = nodeAt(doc, parentOf(path));
  if (path === 'r' || !parent?.children) return path;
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
  if (path === 'r' || !parent?.children) return path;
  const from = placeOf(path);
  const place = Math.max(0, Math.min(parent.children.length - 1, to));
  const [node] = parent.children.splice(from, 1);
  parent.children.splice(place, 0, node);
  return `${parentOf(path)}.${place}`;
}
/* folds a node that has branches, or unfolds it */
export function toggleFold(doc: MindMapDocument, path: string): string {
  const node = nodeAt(doc, path);
  if (!node?.children?.length) return path;
  if (node.folded) delete node.folded;
  else node.folded = true;
  return path;
}
/* folds or unfolds every node that has branches, but the central topic */
export function foldAll(doc: MindMapDocument, folded: boolean): void {
  const each = (node: MindNode): void => {
    for (const child of node.children ?? []) {
      if (child.children?.length) {
        if (folded) child.folded = true;
        else delete child.folded;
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
  if (!places.length) return '';
  let colour: string = COLOURS[places[0] % COLOURS.length];
  let node: DeepReadonly<MindNode> | undefined = doc.root;
  for (const [depth, place] of places.entries()) {
    node = node?.children?.[place];
    if (depth < places.length - 1 && node?.colour) colour = node.colour;
  }
  return colour;
}
