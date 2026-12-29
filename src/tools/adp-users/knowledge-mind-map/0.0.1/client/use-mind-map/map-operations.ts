/* Where the nodes of a mind map stand, and what a person does with them by its menus. */
import {
  MODE_LABELS,
  TEXT_MODES,
  addChild,
  addNote,
  addSibling,
  foldAll,
  mapMode,
  moveIn,
  moveOut,
  moveTo,
  moveUnder,
  movedCopy,
  nodeAt,
  parentOf,
  placeOf,
  placesFor,
  remove,
  setMapMode,
  setMode,
  toggleFold,
  whyNotIn,
  whyNotOut,
  whyNotUnder,
} from '../../format/operations';
import { hierarchyText } from '../../format/hierarchy-text';
import { type Placed, type PlacedNote, laidOut } from '../laid-out';
import {
  type Change,
  type DeepReadonly,
  type Item,
  KEYS,
  type MenuEntry,
  type ToolHost,
} from '../../../../../../core/client/portal/tool/kit';
import type { MindMapDocument, MindNode } from '../../document';
import { present } from '../../../../../../core/platform/present';
import { noteMark } from '../notes';
import type { MapState } from './map-state';

/** What the other parts of the page take from here. */
export interface MapOperationsParts {
  readonly node: (path: string) => DeepReadonly<MindNode> | undefined;
  readonly actions: (path: string) => MenuEntry[];
  readonly mark: (path: string) => void;
  readonly moving: string;
  readonly onto: string;
  readonly nodes: Placed[];
  readonly placedNotes: PlacedNote[];
  readonly width: number;
  readonly height: number;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly run: (operation: (doc: MindMapDocument) => string, typing?: boolean) => void;
  readonly typed: (path: string, text: string) => void;
  readonly everything: (at: { x: number; y: number } | null) => MenuEntry[];
}

/* what it is handed */
interface MapOperationsPartsGiven {
  readonly doc: DeepReadonly<MindMapDocument>;
  readonly pick: (element: string) => void;
  readonly locked: boolean;
  readonly change: Change<MindMapDocument>;
  readonly host: ToolHost;
  readonly item: Item;
  readonly picked: string;
}

/** Where the nodes of a mind map stand, and what a person does with them by its menus. */
export function makeMapOperations(
  { doc, pick, locked, change, host, item, picked }: MapOperationsPartsGiven,
  { dragging, linked, laid, focusing, again, renamingNow, rename, offered }: MapState,
): MapOperationsParts {
  const drawn = dragging?.of === doc ? movedCopy(doc, dragging.path, dragging.to) : doc;
  const moving = dragging?.of === doc ? `${parentOf(dragging.path)}.${dragging.to}` : '';
  const onto = dragging?.of === doc ? (dragging.onto ?? '') : '';
  const { nodes, notes: placedNotes, origin, width, height } = laidOut(drawn, linked);
  laid.current = nodes;
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const one = nodes.find(placed => placed.node.id === id) ?? placedNotes.find(placed => placed.note.id === id);
    return one && { x: one.x, y: one.y, width: one.width, height: one.height };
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
      typing,
    ).then(() => {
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
  /* puts a node and everything under it on the clipboard as text; a browser may refuse it */
  const copyHierarchy = async (of: DeepReadonly<MindNode>): Promise<void> => {
    try {
      await navigator.clipboard.writeText(hierarchyText(of));
    } catch {
      host.problems.failed(item, 'The hierarchy could not be put on the clipboard.');
      return;
    }
    host.shell.toast('Copied the hierarchy');
  };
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
      /* copying changes nothing, so it is there on a map that cannot be changed too */
      {
        label: 'Copy hierarchy',
        icon: 'copy',
        action: () => void copyHierarchy(one),
      },
      !root && '-',
      !root && {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no ?? (placeOf(path) === 0 ? 'It is the first.' : null),
        action: () => {
          run(d => moveTo(d, path, placeOf(path) - 1));
        },
      },
      !root && {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no ?? (placeOf(path) === siblings - 1 ? 'It is the last.' : null),
        action: () => {
          run(d => moveTo(d, path, placeOf(path) + 1));
        },
      },
      !root && {
        label: 'Move In',
        sub: 'Under the branch before it',
        shortcut: sideOf(path) < 0 ? KEYS.moveLeft : KEYS.moveRight,
        disabled: no ?? whyNotIn(doc, path),
        action: () => {
          run(d => moveIn(d, path));
        },
      },
      !root && {
        label: 'Move Out',
        sub: 'Next to the node it is under',
        shortcut: sideOf(path) < 0 ? KEYS.moveRight : KEYS.moveLeft,
        disabled: no ?? whyNotOut(doc, path),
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
  return {
    node,
    actions,
    mark,
    moving,
    onto,
    nodes,
    placedNotes,
    width,
    height,
    boxOf,
    run,
    typed,
    everything,
  };
}
