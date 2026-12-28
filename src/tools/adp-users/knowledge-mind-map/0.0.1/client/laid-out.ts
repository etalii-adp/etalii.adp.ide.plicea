/* Where the nodes and the notes of a mind map stand. */
import type { DeepReadonly, Doing, MenuEntry, Presence } from '../../../../../core/client/common/tool/kit';
import type { MindMapDocument, MindNode, MindNote, TextMode } from '../document';
import { LINK_ICON_WIDTH } from '../../../../ide/ide-links/0.0.1/client/public';
import { sizeOf } from './sizes';
import { COLOURS, mapMode } from './operations';
import { nth } from '../../../../../core/platform/present';

export const named = (word: string): string => nth(word, 0).toUpperCase() + word.slice(1);

/* what a mind map asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the room between two nodes under each other, the room between a node and its branches, and the margin around the
   diagram; how high a node is comes of its text mode (sizes.ts) */
const NODE = { gap: 8, reach: 46, margin: 28 } as const;

/* one node as it is drawn: where, how large, in which colour, in which text mode, and on which side of the central
   topic */
export interface Placed {
  path: string;
  node: DeepReadonly<MindNode>;
  x: number;
  y: number;
  width: number;
  height: number;
  mode: TextMode;
  colour: string;
  /* 1 to the right, -1 to the left, 0 for the central topic */
  side: number;
  from?: Placed;
  /* how many branches it has that do not show, as it is folded */
  hidden: number;
}

/* a note as it is drawn: where on the plane, and how large */
export interface PlacedNote {
  note: DeepReadonly<MindNote>;
  x: number;
  y: number;
  width: number;
  height: number;
}

/* what a node shows beside its text: the button of its link, and the link icon after its name where it is linked
   with items of other documents (ide-links) */
export const besides = (
  node: DeepReadonly<MindNode>,
  linked: ReadonlySet<string>,
  root: boolean,
): { root: boolean; link: boolean; icon: number } => ({
  root,
  link: !!node.link,
  icon: node.id && linked.has(node.id) ? LINK_ICON_WIDTH : 0,
});

/* how a node is drawn in the mode it shows in: the map's where it has none of its own */
const sized = (
  node: DeepReadonly<MindNode>,
  mode: TextMode,
  linked: ReadonlySet<string>,
  root = false,
): { width: number; height: number } => sizeOf(node.text, mode, besides(node, linked, root));

const shownUnder = (node: DeepReadonly<MindNode>): ReadonlyArray<DeepReadonly<MindNode>> =>
  node.folded ? [] : (node.children ?? []);

/* how high a node is with everything under it */
const tall = (node: DeepReadonly<MindNode>, mode: TextMode, linked: ReadonlySet<string>): number => {
  const own = sized(node, node.mode ?? mode, linked).height + NODE.gap;
  const under = shownUnder(node).reduce((sum, child) => sum + tall(child, mode, linked), 0);
  return Math.max(own, under);
};

/* places a node and what is under it: its middle at a height, its near edge at x */
export function place(
  node: DeepReadonly<MindNode>,
  path: string,
  edge: number,
  middle: number,
  side: number,
  colour: string,
  from: Placed,
  into: Placed[],
  map: TextMode,
  linked: ReadonlySet<string>,
): void {
  const mode = node.mode ?? map;
  const { width, height } = sized(node, mode, linked);
  const placed: Placed = {
    path,
    node,
    x: side > 0 ? edge : edge - width,
    y: middle - height / 2,
    width,
    height,
    mode,
    colour: node.colour ?? colour,
    side,
    from,
    hidden: node.folded ? (node.children?.length ?? 0) : 0,
  };
  into.push(placed);
  const under = shownUnder(node);
  let top = middle - under.reduce((sum, child) => sum + tall(child, map, linked), 0) / 2;
  under.forEach((child, i) => {
    const height = tall(child, map, linked);
    place(
      child,
      `${path}.${i}`,
      side > 0 ? placed.x + width + NODE.reach : placed.x - NODE.reach,
      top + height / 2,
      side,
      placed.colour,
      placed,
      into,
      map,
      linked,
    );
    top += height;
  });
}

/* Every node of a mind map placed, and its notes, with the middle of its central topic (origin) that the places of the
   notes are counted from. */
export function laidOut(
  doc: DeepReadonly<MindMapDocument>,
  linked: ReadonlySet<string> = new Set(),
): {
  nodes: Placed[];
  notes: PlacedNote[];
  origin: { x: number; y: number };
  width: number;
  height: number;
} {
  const map = mapMode(doc);
  const branches = shownUnder(doc.root);
  const right = Math.ceil(branches.length / 2);
  const heightOf = (from: number, to: number): number =>
    branches.slice(from, to).reduce((sum, branch) => sum + tall(branch, map, linked), 0);
  const rootMode = doc.root.mode ?? map;
  const rootSize = sized(doc.root, rootMode, linked, true);
  const height = Math.max(heightOf(0, right), heightOf(right, branches.length), rootSize.height + 8);
  const root: Placed = {
    path: 'r',
    node: doc.root,
    x: -rootSize.width / 2,
    y: height / 2 - rootSize.height / 2,
    width: rootSize.width,
    height: rootSize.height,
    mode: rootMode,
    colour: '',
    side: 0,
    hidden: 0,
  };
  const nodes: Placed[] = [root];
  const side = (from: number, to: number, sign: number): void => {
    let top = (height - heightOf(from, to)) / 2;
    for (let i = from; i < to; i++) {
      const tallness = tall(nth(branches, i), map, linked);
      place(
        nth(branches, i),
        `r.${i}`,
        (sign * rootSize.width) / 2 + sign * NODE.reach,
        top + tallness / 2,
        sign,
        nth(COLOURS, i % COLOURS.length),
        root,
        nodes,
        map,
        linked,
      );
      top += tallness;
    }
  };
  side(0, right, 1);
  side(right, branches.length, -1);
  /* the notes, from the middle of the central topic */
  const notes: PlacedNote[] = (doc.notes ?? []).map(note => ({
    note,
    x: note.x,
    y: height / 2 + note.y,
    width: note.width,
    height: note.height,
  }));
  const boxes = [...nodes, ...notes];
  const left = Math.min(...boxes.map(box => box.x));
  const top = Math.min(0, ...notes.map(note => note.y));
  for (const box of boxes) {
    box.x += NODE.margin - left;
    box.y += NODE.margin - top;
  }
  return {
    nodes,
    notes,
    origin: { x: NODE.margin - left, y: height / 2 + NODE.margin - top },
    width: Math.max(...boxes.map(box => box.x + box.width)) + NODE.margin,
    height: Math.max(height + NODE.margin - top, ...notes.map(note => note.y + note.height)) + NODE.margin,
  };
}
