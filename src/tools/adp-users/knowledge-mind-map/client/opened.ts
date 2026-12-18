import type { Shown } from '../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { MindMapDocument, MindNode, TextMode, MindNote } from '../document';
import {
  addChild,
  addNote,
  changeNote,
  COLOUR_VALUE,
  colourCss,
  COLOURS,
  inherited,
  isTextMode,
  mapMode,
  MODE_LABELS,
  newNodeId,
  NOTE_COLOURS,
  nodeAt,
  noteOf,
  remove,
  removeNote,
  setMapMode,
  setMode,
  TEXT_MODES,
  parentOf,
  placeOf,
} from './operations';
import { noteMark, noteMarked } from './notes';
import {
  inFull,
  removes,
  typed,
  toolBy,
  type Tool,
  type MenuEntry,
  type Presence,
  type Doing,
  type DeepReadonly,
  middle,
} from '../../../../core/client/common/tool/kit';
import { LINK_ICON_WIDTH } from '../../../ide/ide-links/client/public';
import { sizeOf } from './sizes';

const named = (word: string): string => word[0].toUpperCase() + word.slice(1);

export { nodeAt };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  MindMap,
}: {
  MindMap: (props: Shown<MindMapDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<MindMapDocument>({
      View: shown =>
        MindMap({
          ...shown,
          together: {
            offer: () => host.collaboration.offer(shown.item),
            presence: () => host.collaboration.presence(shown.item),
            watch: changed => host.collaboration.watch(shown.item, changed),
            report: what => host.collaboration.report(shown.item, what),
            follow: id => host.collaboration.follow(shown.item, id),
          },
        }),
      empty: () => ({ root: { id: newNodeId(), text: 'Central topic' } }),
      offers: [
        {
          title: 'Nodes',
          entries: [
            { id: 'branch', label: 'Branch', icon: 'mindmap', colour: 'purple' },
            { id: 'note', label: 'Note', icon: 'note', colour: 'yellow' },
          ],
        },
      ],
      /* A branch goes under the node that is marked, and under the central topic when none is; a note goes where it was
       dropped, or beside the central topic, and is marked. */
      add: (doc, { entry, at, picked }) => {
        if (entry !== 'note') return addChild(doc, nodeAt(doc, picked) ? picked : 'r');
        const origin = laidOut(doc).origin;
        const place = at ? { x: at.x - origin.x, y: at.y - origin.y } : { x: 40, y: 60 };
        return noteMark(addNote(doc, place, { author: host.shell.me() }));
      },
      sheet: (doc, path, sheets) => {
        const marked = noteMarked(path);
        if (marked) {
          const note = noteOf(doc, marked);
          if (!note) return null;
          const { change, locked } = sheets;
          const added = note.addedAt ? new Date(note.addedAt) : undefined;
          return {
            icon: 'note',
            colour: note.colour,
            title: 'Note',
            subtitle: 'On ' + sheets.item.name,
            groups: [
              [
                'Note',
                [
                  ['Added by', note.author || 'Unknown'],
                  ['Added', added && !Number.isNaN(added.getTime()) ? inFull(added) : 'Unknown'],
                  [
                    'Colour',
                    {
                      swatch: note.colour,
                      swatches: NOTE_COLOURS.map(name => [name, named(name), colourCss(name)] as const),
                      set: colour => void change(doc => changeNote(doc, marked, { colour })),
                      lock: locked,
                    },
                  ],
                ],
              ],
              [
                'Text',
                [
                  [
                    'Text',
                    typed(note.text, text => void change(doc => changeNote(doc, marked, { text })), locked, true),
                  ],
                  ['Stored as', 'Markdown, in the mind map'],
                ],
              ],
              [
                'Layout',
                [
                  ['Position', `${Math.round(note.x)}, ${Math.round(note.y)} from the central topic`],
                  ['Size', `${Math.round(note.width)} × ${Math.round(note.height)}`],
                ],
              ],
              removes('note', () => void change(doc => removeNote(doc, marked), ''), locked),
            ],
          };
        }
        const node = nodeAt(doc, path);
        if (!node) return null;
        const { change, locked } = sheets;
        const places = path.split('.');
        const depth = places.length - 1;
        return {
          icon: 'mindmap',
          title: node.text,
          subtitle: depth ? (depth === 1 ? 'Main branch' : 'Branch') : 'Central topic',
          groups: [
            [
              'Node',
              [
                [
                  'Text',
                  typed(
                    node.text,
                    text => void change(doc => void (nodeAt(doc, path)!.text = text || 'Branch')),
                    locked,
                  ),
                ],
                ['In', sheets.item.name],
                ['Branches', String(node.children?.length ?? 0) + (node.folded ? ', folded' : '')],
                /* how its text shows: in the map's mode, or in one of its own */
                [
                  'Text mode',
                  {
                    field: node.mode ?? '',
                    options: [
                      ['', `As the map (${MODE_LABELS[mapMode(doc)]})`],
                      ...TEXT_MODES.map(mode => [mode, MODE_LABELS[mode]] as const),
                    ],
                    set: value => void change(doc => void setMode(doc, path, isTextMode(value) ? value : undefined)),
                    lock: locked,
                  },
                ],
              ],
            ],
            /* the mode of the map, which every node without one of its own shows its text in */
            !depth && [
              'Map',
              [
                [
                  'Text mode of nodes',
                  {
                    field: mapMode(doc),
                    options: TEXT_MODES.map(mode => [mode, MODE_LABELS[mode]] as const),
                    set: value => void change(doc => void (isTextMode(value) && setMapMode(doc, value))),
                    lock: locked,
                  },
                ],
                ['Notes', String(doc.notes?.length ?? 0)],
              ],
            ],
            [
              'Note',
              [
                [
                  'Note',
                  typed(
                    node.note ?? '',
                    note => void change(doc => void (nodeAt(doc, path)!.note = note || undefined)),
                    locked,
                    true,
                  ),
                ],
              ],
            ],
            /* the colour of a branch, picked as every colour is in the Properties: the palette, or a value */
            !!depth && [
              'Colour',
              [
                [
                  'Colour',
                  {
                    swatch: node.colour ?? '',
                    swatches: [
                      ['', `Automatic (${named(inherited(doc, path))})`, colourCss(inherited(doc, path))] as const,
                      ...COLOURS.map(name => [name, named(name), colourCss(name)] as const),
                    ],
                    set: value => void change(doc => void (nodeAt(doc, path)!.colour = value || undefined)),
                    lock: locked,
                  },
                ],
                [
                  'Colour value',
                  typed(
                    node.colour && COLOUR_VALUE.test(node.colour) ? node.colour : '',
                    value => {
                      const colour = value.trim().toLowerCase();
                      if (!colour || COLOUR_VALUE.test(colour))
                        void change(doc => void (nodeAt(doc, path)!.colour = colour || undefined));
                    },
                    locked,
                  ),
                ],
              ],
            ],
            host.properties.leads(node.link, sheets, (doc, link) => void (nodeAt(doc, path)!.link = link)),
            /* the central topic stays: a mind map is around one */
            !!depth &&
              removes(
                'branch',
                () => {
                  let next = '';
                  void change(
                    doc => void (next = remove(doc, path)),
                    () => next,
                  );
                },
                locked,
              ),
          ],
        };
      },
    }),
  );

/* what a mind map asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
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
const besides = (node: DeepReadonly<MindNode>, linked: ReadonlySet<string>, root: boolean) => ({
  root,
  link: !!node.link,
  icon: node.id && linked.has(node.id) ? LINK_ICON_WIDTH : 0,
});

/* whether a compact node cuts what it says short */
export const cutShort = (node: DeepReadonly<MindNode>, side: number, linked: ReadonlySet<string>): boolean =>
  sizeOf(node.text, 'expanded', besides(node, linked, !side)).width >
  sizeOf(node.text, 'compact', besides(node, linked, !side)).width;

/* how a node is drawn in the mode it shows in: the map's where it has none of its own */
const sized = (
  node: DeepReadonly<MindNode>,
  mode: TextMode,
  linked: ReadonlySet<string>,
  root = false,
): { width: number; height: number } => sizeOf(node.text, mode, besides(node, linked, root));

const shownUnder = (node: DeepReadonly<MindNode>): readonly DeepReadonly<MindNode>[] =>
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
      const tallness = tall(branches[i], map, linked);
      place(
        branches[i],
        `r.${i}`,
        (sign * rootSize.width) / 2 + sign * NODE.reach,
        top + tallness / 2,
        sign,
        COLOURS[i % COLOURS.length],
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

/* A mind map that is larger than its room opens with its middle in the middle, as every diagram does, and from side
   to side with its central topic there. It stays where a person scrolls it to after that. */
export const centred = (surface: HTMLElement | null): void => {
  const topic = surface?.querySelector('[data-el="r"]');
  if (!surface || !topic || surface.dataset.middle) return;
  middle(surface);
  const [box, room] = [topic.getBoundingClientRect(), surface.getBoundingClientRect()];
  surface.scrollLeft += (box.left + box.right) / 2 - (room.left + room.right) / 2;
};

/* The node a dragged node is let go onto, where the pointer is over one, and where it is not the place among its
   siblings it goes to: a node that is not one of its siblings takes it wherever the pointer is on it; a sibling takes
   it while the pointer is on the half of it nearer to the dragged node, and changes places with it once the pointer is
   further, so that a sibling can be reached to be let go onto before it moves aside. None of the dragged node's own,
   nor the dragged node itself, takes it. */
export function dropOn(
  nodes: readonly Placed[],
  dragged: string,
  at: { x: number; y: number },
): { onto?: string; swap?: number } | undefined {
  /* nothing where the pointer is over no node, and neither onto nor swap where it is over the dragged node's own */
  const own = nodes.find(one => one.path === dragged);
  for (const one of nodes) {
    const high = one.height;
    if (at.x < one.x || at.x > one.x + one.width || at.y < one.y || at.y > one.y + high) continue;
    if (one.path === dragged || one.path.startsWith(`${dragged}.`)) return {};
    if (one.path === 'r' || parentOf(one.path) !== parentOf(dragged) || !own) return { onto: one.path };
    /* how far into the sibling the pointer is, from the side the dragged node is on: 0 at its near edge, 1 at its far */
    const into = own.y < one.y ? (at.y - one.y) / high : (one.y + high - at.y) / high;
    return into < 0.6 ? { onto: one.path } : { swap: placeOf(one.path) };
  }
  return undefined;
}

/* the node a key walks to from a node: the one above or below it among the siblings that show on its side, the first
   of its branches that show on a side, or the node it is under */
export function walk(nodes: readonly Placed[], from: Placed, key: string): Placed | undefined {
  const parent = from.path === 'r' ? null : parentOf(from.path);
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    if (parent === null) return undefined;
    const row = nodes.filter(node => parentOf(node.path) === parent && node.side === from.side && node.path !== 'r');
    row.sort((one, other) => one.y - other.y);
    const at = row.indexOf(from) + (key === 'ArrowUp' ? -1 : 1);
    return row[at];
  }
  const outward = key === 'ArrowRight' ? 1 : -1;
  if (from.side === -outward) return nodes.find(node => node.path === parent);
  const under = nodes.filter(node => parentOf(node.path) === from.path && node.side === (from.side || outward));
  under.sort((one, other) => Math.abs(one.y - from.y) - Math.abs(other.y - from.y));
  return under[0];
}
