import type { ToolHost, Item, StickyNotesOf, Collaborator } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import {
  type Shown,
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
  showMiddle,
  middleOf,
  take,
  still,
  onPlane,
  KEYS,
  type KeyScope,
  markKept,
  type Marked,
} from '../../../../../core/client/common/tool/kit';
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
  pathOf,
  movedCopy,
  addSibling,
  toggleFold,
  moveTo,
  whyNotIn,
  moveIn,
  whyNotOut,
  moveOut,
  placesFor,
  whyNotUnder,
  moveUnder,
  foldAll,
} from './operations';
import { noteMark, noteMarked, useNotes } from './notes';
import { LINK_ICON_WIDTH, useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';
import { sizeOf } from './sizes';
import { useState, useEffect, useRef, useLayoutEffect } from 'preact/hooks';
import { present } from '../../../../../core/platform/present';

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
            report: what => {
              host.collaboration.report(shown.item, what);
            },
            follow: id => {
              host.collaboration.follow(shown.item, id);
            },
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
        if (entry !== 'note') {
          return addChild(doc, nodeAt(doc, picked) ? picked : 'r');
        }
        const origin = laidOut(doc).origin;
        const place = at ? { x: at.x - origin.x, y: at.y - origin.y } : { x: 40, y: 60 };
        return noteMark(addNote(doc, place, { author: host.shell.me() }));
      },
      sheet: (doc, path, sheets) => {
        const marked = noteMarked(path);
        if (marked) {
          const note = noteOf(doc, marked);
          if (!note) {
            return null;
          }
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
                      set: colour =>
                        void change(doc => {
                          changeNote(doc, marked, { colour });
                        }),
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
                    typed(
                      note.text,
                      text =>
                        void change(doc => {
                          changeNote(doc, marked, { text });
                        }),
                      locked,
                      true,
                    ),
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
              removes(
                'note',
                () =>
                  void change(doc => {
                    removeNote(doc, marked);
                  }, ''),
                locked,
              ),
            ],
          };
        }
        const node = nodeAt(doc, path);
        if (!node) {
          return null;
        }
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
                    text =>
                      void change(
                        doc => void (present(nodeAt(doc, path), 'nodeAt(doc, path)').text = text || 'Branch'),
                      ),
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
                    note =>
                      void change(
                        doc => void (present(nodeAt(doc, path), 'nodeAt(doc, path)').note = note || undefined),
                      ),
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
                    set: value =>
                      void change(
                        doc => void (present(nodeAt(doc, path), 'nodeAt(doc, path)').colour = value || undefined),
                      ),
                    lock: locked,
                  },
                ],
                [
                  'Colour value',
                  typed(
                    node.colour && COLOUR_VALUE.test(node.colour) ? node.colour : '',
                    value => {
                      const colour = value.trim().toLowerCase();
                      if (!colour || COLOUR_VALUE.test(colour)) {
                        void change(
                          doc => void (present(nodeAt(doc, path), 'nodeAt(doc, path)').colour = colour || undefined),
                        );
                      }
                    },
                    locked,
                  ),
                ],
              ],
            ],
            host.properties.leads(
              node.link,
              sheets,
              (doc, link) => void (present(nodeAt(doc, path), 'nodeAt(doc, path)').link = link),
            ),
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
  if (!surface || !topic || surface.dataset.middle) {
    return;
  }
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
    if (at.x < one.x || at.x > one.x + one.width || at.y < one.y || at.y > one.y + high) {
      continue;
    }
    if (one.path === dragged || one.path.startsWith(`${dragged}.`)) {
      return {};
    }
    if (one.path === 'r' || parentOf(one.path) !== parentOf(dragged) || !own) {
      return { onto: one.path };
    }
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
    if (parent === null) {
      return undefined;
    }
    const row = nodes.filter(node => parentOf(node.path) === parent && node.side === from.side && node.path !== 'r');
    row.sort((one, other) => one.y - other.y);
    const at = row.indexOf(from) + (key === 'ArrowUp' ? -1 : 1);
    return row[at];
  }
  const outward = key === 'ArrowRight' ? 1 : -1;
  if (from.side === -outward) {
    return nodes.find(node => node.path === parent);
  }
  const under = nodes.filter(node => parentOf(node.path) === from.path && node.side === (from.side || outward));
  under.sort((one, other) => Math.abs(one.y - from.y) - Math.abs(other.y - from.y));
  return under[0];
}

/* what MindMap is drawn with (useMindMap) */
export type DrawnMindMap =
  | {
      stop: 0;
      up: (() => void) | undefined;
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      picked: string;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      up: (() => void) | undefined;
      locked: boolean;
      together: Together | undefined;
      shared: Presence | null;
      dragging: { path: string; to: number; of: object; onto?: string } | null;
      renaming: string | null;
      rename: Dispatch<StateUpdater<string | null>>;
      renamingNow: RefObject<string | null>;
      focusing: RefObject<boolean>;
      plane: RefObject<HTMLDivElement | null>;
      notes: StickyNotesOf;
      looked: () => void;
      linked: ReadonlySet<string>;
      moving: string;
      onto: string;
      nodes: Placed[];
      placedNotes: PlacedNote[];
      width: number;
      height: number;
      others: readonly Collaborator[];
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      run: (operation: (doc: MindMapDocument) => string, typing?: boolean) => void;
      typed: (path: string, text: string) => void;
      actions: (path: string) => MenuEntry[];
      everything: (at: { x: number; y: number } | null) => MenuEntry[];
      keys: KeyScope;
      press: (event: PointerEvent, path: string) => void;
    };

/* what MindMap shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useMindMap({
  host,
  item,
  doc,
  picked,
  pick,
  named,
  open,
  up,
  locked,
  change,
  together,
}: Shown<MindMapDocument> & { together?: Together }): DrawnMindMap {
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the node that is marked, by its id, and the document it was marked in */
  const marked = useRef<Marked<DeepReadonly<MindMapDocument>>>({});
  /* the node that is dragged among its siblings and the place it is at, for the document it was dragged on, and the node
     it goes under where it is let go now, by its path as the dragged map is drawn */
  const [dragging, drag] = useState<{ path: string; to: number; of: object; onto?: string } | null>(null);
  /* the node whose text is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  /* the marked node takes the focus once it is drawn, after a key or the menu changed what is marked */
  const focusing = useRef(false);
  const plane = useRef<HTMLDivElement>(null);
  const laid = useRef<Placed[]>([]);
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
      return;
    }
    if (!focusing.current || renaming) {
      return;
    }
    focusing.current = false;
    plane.current?.querySelector<HTMLElement>(`.kn[data-el="${picked}"]`)?.focus();
  });
  /* the notes of the map: what draws them, and the keys of the one that is selected */
  const notes = useNotes({
    doc: doc?.root ? doc : { root: { text: '' } },
    picked,
    pick,
    change,
    locked,
    plane,
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
  });
  /* what this page marked, told to the others while the mind map is shared: a node, or a note */
  const markedNow = doc?.root ? (nodeAt(doc, picked)?.id ?? noteMarked(picked) ?? undefined) : undefined;
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedNow ? [markedNow] : [] });
    }
  }, [!!shared, markedNow]);
  /* a node that is marked stays marked where another's change gave it another path, as a branch added above it */
  useLayoutEffect(() => {
    if (!shared || !doc?.root) {
      return;
    }
    const now = markKept(marked.current, doc, picked, {
      idAt: (of, path) => (of.root ? (nodeAt(of, path)?.id ?? noteMarked(path) ?? undefined) : undefined),
      placeOf: pathOf,
    });
    marked.current = now.marked;
    if (now.pick) {
      pick(now.pick);
    }
  });
  /* following another: the place it looks at comes to the middle of this page's surface (FR-027) */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* where this page looks, told to the others once the surface was moved or zoomed */
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* the nodes that are linked with items of other documents, which show the link icon after their names (ide-links) */
  const linked = useLinkedKeys(host, item);
  if (!doc?.root) {
    return { stop: 0 as const, up };
  }
  const drawn = dragging && dragging.of === doc ? movedCopy(doc, dragging.path, dragging.to) : doc;
  const moving = dragging && dragging.of === doc ? `${parentOf(dragging.path)}.${dragging.to}` : '';
  const onto = dragging && dragging.of === doc ? (dragging.onto ?? '') : '';
  const { nodes, notes: placedNotes, origin, width, height } = laidOut(drawn, linked);
  laid.current = nodes;
  /* the others' marked nodes, where they show */
  const others = shared?.others ?? [];
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const one = nodes.find(placed => placed.node.id === id) ?? placedNotes.find(placed => placed.note.id === id);
    return one && { x: one.x, y: one.y, width: one.width, height: one.height };
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* marks a node and gives it the focus */
  const mark = (path: string): void => {
    focusing.current = true;
    pick(path);
  };
  /* changes the document as an operation does, and marks the node it answers; typing starts in a node it added */
  const run = (operation: (doc: MindMapDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    focusing.current = true;
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
      /* the marked node takes the focus once more where it is now: a node that moved to another parent is drawn anew,
         and the one that had the focus may be gone, with the keys that would have reached the map */
      focusing.current = true;
      again(times => times + 1);
    });
  };
  const typed = (path: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    focusing.current = true;
    const was = nodeAt(doc, path)?.text;
    if (locked || was === undefined || text.trim() === was) {
      return;
    }
    void change(
      doc =>
        void (present(nodeAt(doc, path), 'nodeAt(doc, path)').text =
          text.trim() || (path === 'r' ? 'Central topic' : 'Branch')),
    );
  };
  const node = (path: string): DeepReadonly<MindNode> | undefined => (path ? nodeAt(doc, path) : undefined);
  /* the side of the central topic a node is drawn on: 1 to the right, -1 to the left, 0 for the topic */
  const sideOf = (path: string): number => laid.current.find(one => one.path === path)?.side ?? 1;
  /* what can be done to a node, for its context menu */
  const actions = (path: string): MenuEntry[] => {
    const one = node(path);
    if (!one) {
      return [];
    }
    const root = path === 'r';
    const siblings = root ? 0 : (node(parentOf(path))?.children?.length ?? 0);
    const no = locked ? 'The mind map cannot be changed.' : null;
    return [
      {
        label: 'Add Branch',
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addChild(d, path), true);
        },
      },
      !root && {
        label: 'Add Sibling',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addSibling(d, path), true);
        },
      },
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(path);
        },
      },
      /* how its text shows: in the map's mode, or in one of its own */
      {
        label: 'Text Mode',
        disabled: no,
        submenu: [
          {
            label: `As the Map (${MODE_LABELS[mapMode(doc)]})`,
            checked: !one.mode,
            action: () => {
              run(d => setMode(d, path, undefined));
            },
          },
          '-',
          ...TEXT_MODES.map(mode => ({
            label: MODE_LABELS[mode],
            checked: one.mode === mode,
            action: () => {
              run(d => setMode(d, path, mode));
            },
          })),
        ],
      },
      /* linked with an item of another document (ide-links): by its id, or by its path where it has none yet */
      host.links.entry(item, one.id ?? `@${path}`, no),
      !!one.children?.length && {
        label: one.folded ? 'Expand' : 'Collapse',
        shortcut: KEYS.fold,
        disabled: no,
        action: () => {
          run(d => toggleFold(d, path));
        },
      },
      !root && '-',
      !root && {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no || (placeOf(path) === 0 ? 'It is the first.' : null),
        action: () => {
          run(d => moveTo(d, path, placeOf(path) - 1));
        },
      },
      !root && {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no || (placeOf(path) === siblings - 1 ? 'It is the last.' : null),
        action: () => {
          run(d => moveTo(d, path, placeOf(path) + 1));
        },
      },
      !root && {
        label: 'Move In',
        sub: 'Under the branch before it',
        shortcut: sideOf(path) < 0 ? KEYS.moveLeft : KEYS.moveRight,
        disabled: no || whyNotIn(doc, path),
        action: () => {
          run(d => moveIn(d, path));
        },
      },
      !root && {
        label: 'Move Out',
        sub: 'Next to the node it is under',
        shortcut: sideOf(path) < 0 ? KEYS.moveRight : KEYS.moveLeft,
        disabled: no || whyNotOut(doc, path),
        action: () => {
          run(d => moveOut(d, path));
        },
      },
      !root && {
        label: 'Move To',
        disabled: no,
        submenu: placesFor(doc, path).map(place => ({
          label: place.text || '(no text)',
          depth: place.depth,
          disabled: whyNotUnder(doc, path, place.path),
          action: () => {
            run(d => moveUnder(d, path, place.path));
          },
        })),
      },
      !root && '-',
      !root && {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => remove(d, path));
        },
      },
      ...offered(),
    ];
  };
  /* what can be done to the whole map, for the context menu beside its nodes */
  const everything = (at: { x: number; y: number } | null): MenuEntry[] => {
    const no = locked ? 'The mind map cannot be changed.' : null;
    return [
      {
        label: 'Add Branch',
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addChild(d, 'r'), true);
        },
      },
      /* a note where the menu was opened, counted from the middle of the central topic */
      {
        label: 'Add Note',
        icon: 'note',
        disabled: no,
        action: () => {
          run(d =>
            noteMark(
              addNote(d, at ? { x: at.x - origin.x, y: at.y - origin.y } : { x: 40, y: 60 }, {
                author: host.shell.me(),
              }),
            ),
          );
        },
      },
      '-',
      /* the mode the nodes without one of their own show their text in */
      {
        label: 'Text Mode',
        disabled: no,
        submenu: TEXT_MODES.map(mode => ({
          label: MODE_LABELS[mode],
          checked: mapMode(doc) === mode,
          action: () => {
            run(d => {
              setMapMode(d, mode);
              return picked;
            });
          },
        })),
      },
      '-',
      {
        label: 'Expand All',
        disabled: no,
        action: () => {
          run(d => {
            foldAll(d, false);
            return picked;
          });
        },
      },
      {
        label: 'Collapse All',
        disabled: no,
        action: () => {
          run(d => {
            foldAll(d, true);
            return nodeAt(d, picked) ? picked : '';
          });
        },
      },
      ...offered(),
    ];
  };
  /* The keys (keys.ts): those of the menu of the node or note that is selected, and besides them the arrows, which go
     from node to node, or to the central topic where none is selected. */
  const keys: KeyScope = {
    commands: () => {
      if (renaming) {
        return [];
      }
      const notesNow = notes.commands();
      return notesNow.length ? notesNow : node(picked) ? actions(picked) : [];
    },
    keys: event => {
      if (renaming || notes.key(event)) {
        return !renaming;
      }
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      const path = node(picked) ? picked : '';
      if (!path) {
        mark('r');
      } else {
        const from = laid.current.find(one => one.path === path);
        const to = from && walk(laid.current, from, event.key);
        if (to) {
          mark(to.path);
        }
      }
      return true;
    },
  };
  /* a node that is pressed and moved goes up or down among its siblings, which make room for it at once, or onto
     another node, which it goes under once it is let go there */
  const press = (event: PointerEvent, path: string): void => {
    if (event.button || path === 'r' || locked || renaming) {
      return;
    }
    /* the node is moved among its siblings, and the plane stays where it is */
    take(event);
    const [x, y] = [event.clientX, event.clientY];
    const parent = parentOf(path);
    let to: number | null = null;
    let target: string | undefined;
    const move = (moved: PointerEvent): void => {
      if (to === null && still(moved.clientX - x, moved.clientY - y)) {
        return;
      }
      const at = plane.current && onPlane(plane.current, { x: moved.clientX, y: moved.clientY });
      if (!at) {
        return;
      }
      const was = to;
      to ??= placeOf(path);
      /* the node it is dragged over, as the map is drawn now, with the dragged node where it is now */
      const now = `${parent}.${to}`;
      const over = dropOn(laid.current, now, at);
      if (over?.swap !== undefined) {
        to = over.swap;
      } else if (!over) {
        /* Over no node: the sibling nearest the pointer, where they are drawn now, is the place it goes to, once the
           pointer is past its middle from where the dragged node is, so that a sibling is not moved aside before it
           can be reached and let go onto. */
        const own = laid.current.find(one => one.path === now);
        let nearest: Placed | undefined;
        let best = Infinity;
        for (const one of laid.current) {
          if (one.path === 'r' || one.path === now || parentOf(one.path) !== parent) {
            continue;
          }
          const far = Math.hypot(one.x + one.width / 2 - at.x, one.y + one.height / 2 - at.y);
          if (far < best) {
            [best, nearest] = [far, one];
          }
        }
        const middle = nearest && nearest.y + nearest.height / 2;
        if (own && nearest && middle !== undefined && (own.y < nearest.y ? at.y > middle : at.y < middle)) {
          to = placeOf(nearest.path);
        }
      }
      const onto = over?.onto;
      if (to !== was || onto !== target) {
        target = onto;
        drag({ path, to, of: doc, onto });
      }
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', end, true);
      removeEventListener('pointercancel', end, true);
      if (to === null) {
        return;
      }
      /* the click that letting go gives is not one on the node */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      const place = to;
      if (target !== undefined) {
        /* the node goes under the one it was let go onto: in the map as it was drawn, the dragged node at its place */
        const under = target;
        let next = '';
        focusing.current = true;
        void change(
          doc => {
            moveTo(doc, path, place);
            next = moveUnder(doc, `${parent}.${place}`, under);
          },
          () => next,
        ).finally(() => {
          focusing.current = true;
          drag(null);
        });
        return;
      }
      if (place === placeOf(path)) {
        drag(null);
        return;
      }
      focusing.current = true;
      void change(doc => void moveTo(doc, path, place), `${parent}.${place}`).finally(() => {
        focusing.current = true;
        drag(null);
      });
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    addEventListener('pointercancel', end, true);
  };
  return {
    stop: 1 as const,
    host,
    item,
    picked,
    pick,
    named,
    open,
    up,
    locked,
    together,
    shared,
    dragging,
    renaming,
    rename,
    renamingNow,
    focusing,
    plane,
    notes,
    looked,
    linked,
    moving,
    onto,
    nodes,
    placedNotes,
    width,
    height,
    others,
    boxOf,
    run,
    typed,
    actions,
    everything,
    keys,
    press,
  };
}
