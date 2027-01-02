/* The context menus of a Kanban board: of an item, of a column, of a swimlane and of the board as a whole. */
import { KEYS, type MenuEntry, type MenuItem } from '../../../../../../core/client/portal/tool/kit';
import type { KanbanDocument } from '../../document';
import { type Item, columnOf, countIn, laneOf, sortOf } from '../../format/board';
import {
  type Place,
  addColumn,
  addItem,
  addLane,
  heirOf,
  moveEntry,
  moveItems,
  removeParts,
  setSaid,
} from '../../format/operations';
import type { BoardShown, BoardState } from '../use-board';

type Shown = Pick<BoardShown, 'host' | 'item' | 'pick'>;
type Operation = (doc: KanbanDocument) => unknown;

/* an entry that changes the board and keeps what is selected */
const changes = ({ run, no }: BoardState, line: Omit<MenuItem, 'action'>, id: string, by: Operation): MenuItem => ({
  ...line,
  disabled: line.disabled ?? no,
  action: () => {
    run(d => {
      by(d);
      return id;
    });
  },
});
/* an entry that adds something and starts its name */
const adds = (
  { run, no }: BoardState,
  label: string,
  icon: string,
  operation: (doc: KanbanDocument) => string,
): MenuItem => ({
  label,
  icon,
  disabled: no,
  action: () => {
    run(operation, true);
  },
});
const deletion = ({ run, no }: BoardState, label: string, ids: readonly string[], sub?: string): MenuItem => ({
  label,
  sub,
  shortcut: KEYS.remove,
  icon: 'trash',
  disabled: no,
  action: () => {
    run(d => {
      removeParts(d, ids);
      return '';
    });
  },
});
const renames = ({ rename, no }: BoardState, id: string): MenuItem => ({
  label: 'Rename',
  shortcut: KEYS.rename,
  disabled: no,
  action: () => {
    rename(id);
  },
});

/* where an item can go from where it is: up, down, and to each column */
function moves(state: BoardState, item: Item): MenuEntry[] {
  const { doc, at } = state;
  if (!doc) {
    return [];
  }
  const [column, lane] = [columnOf(doc, item)?.id ?? '', laneOf(doc, item)?.id];
  const beside = at(column, lane);
  const here = beside.findIndex(one => one.id === item.id);
  const place = doc.columns.findIndex(one => one.id === column);
  const to = (label: string, icon: string | undefined, shortcut: string, where: Place | undefined): MenuItem =>
    changes(state, { label, icon, shortcut, disabled: where ? undefined : true }, item.id, d => {
      if (where) {
        moveItems(d, [item.id], where);
      }
    });
  const into = (by: number): Place | undefined => {
    const next = doc.columns[place + by];
    return next && { column: next.id, lane };
  };
  const [above, below] = [beside[here - 1], beside[here + 1]];
  return [
    to('Move Left', undefined, KEYS.moveLeft, into(-1)),
    to('Move Right', undefined, KEYS.moveRight, into(1)),
    to('Move Up', 'up', KEYS.moveUp, above && { column, lane, before: above.id }),
    to('Move Down', 'down', KEYS.moveDown, below && { column, lane, before: beside[here + 2]?.id }),
  ];
}
/* the columns, or the swimlanes, as where items go */
function into(state: BoardState, items: readonly Item[], list: 'columns' | 'lanes'): MenuEntry[] {
  const { doc, run, no } = state;
  if (!doc) {
    return [];
  }
  const ids = items.map(one => one.id);
  const isIn = (id: string | undefined): boolean =>
    items.every(one => (list === 'columns' ? columnOf(doc, one)?.id : laneOf(doc, one)?.id) === id);
  const entry = (label: string, id: string | undefined): MenuItem => ({
    label,
    checked: isIn(id),
    disabled: no,
    action: () => {
      run(d => {
        for (const item of d.items.filter(one => ids.includes(one.id))) {
          moveItems(
            d,
            [item.id],
            list === 'columns' ? { column: id ?? item.column, lane: item.lane } : { column: item.column, lane: id },
          );
        }
        return ids.join(' ');
      });
    },
  });
  return [...doc[list].map(one => entry(one.name, one.id)), ...(list === 'lanes' ? [entry('None', undefined)] : [])];
}
const ways = (state: BoardState, items: readonly Item[]): MenuEntry[] => [
  { label: 'Column', icon: 'columns', submenu: into(state, items, 'columns') },
  ...(state.doc?.lanes.length ? [{ label: 'Swimlane', icon: 'queue', submenu: into(state, items, 'lanes') }] : []),
];

function itemMenu({ host, item: of, pick }: Shown, state: BoardState, item: Item): MenuEntry[] {
  const { no, panel, offered } = state;
  const me = host.shell.me();
  return [
    {
      label: 'Open',
      shortcut: KEYS.open,
      icon: 'sidebar',
      action: () => {
        pick(item.id);
        panel.show(true);
      },
    },
    renames(state, item.id),
    host.links.entry(of, item.id, no),
    '-',
    ...(me
      ? [
          item.assignee === me
            ? changes(state, { label: 'Assign to Nobody', icon: 'user' }, item.id, d => {
                setSaid(d, item.id, 'assignee', '');
              })
            : changes(state, { label: 'Assign to Me', icon: 'user' }, item.id, d => {
                setSaid(d, item.id, 'assignee', me);
              }),
        ]
      : []),
    ...ways(state, [item]),
    { label: 'Move', icon: 'move', submenu: moves(state, item) },
    '-',
    deletion(state, 'Delete', [item.id]),
    ...offered(),
  ];
}
/* the two ways a column or a swimlane goes among the others */
function order(state: BoardState, id: string, list: 'columns' | 'lanes'): MenuEntry[] {
  const all = state.doc?.[list] ?? [];
  const at = all.findIndex(one => one.id === id);
  const names =
    list === 'columns'
      ? ([
          ['Move Left', undefined, KEYS.moveLeft],
          ['Move Right', undefined, KEYS.moveRight],
        ] as const)
      : ([
          ['Move Up', 'up', KEYS.moveUp],
          ['Move Down', 'down', KEYS.moveDown],
        ] as const);
  return names.map(([label, icon, shortcut], way) => {
    const before = way ? all[at + 2]?.id : all[at - 1]?.id;
    return changes(
      state,
      { label, icon, shortcut, disabled: (way ? at + 1 < all.length : at > 0) ? undefined : true },
      id,
      d => {
        moveEntry(d[list], id, before);
      },
    );
  });
}
const counted = (count: number): string => `${count} ${count === 1 ? 'item' : 'items'}`;

function columnMenu({ host, item }: Shown, state: BoardState, id: string): MenuEntry[] {
  const { doc, no } = state;
  const count = doc ? countIn(doc, id) : 0;
  const heir = doc?.columns[heirOf(doc, id)];
  const last = count && !heir ? 'It is the last column, and has items in it' : undefined;
  return [
    renames(state, id),
    host.links.entry(item, id, no),
    adds(state, 'Add Item', 'note', d => addItem(d, {}, { column: id })),
    '-',
    ...order(state, id, 'columns'),
    '-',
    {
      ...deletion(state, 'Delete', [id], count && heir ? `${counted(count)} to ${heir.name}` : undefined),
      ...(last ? { disabled: no ?? last } : {}),
    },
    ...state.offered(),
  ];
}
function laneMenu({ host, item }: Shown, state: BoardState, id: string): MenuEntry[] {
  const { doc, folded, no } = state;
  const count = doc?.items.filter(one => laneOf(doc, one)?.id === id).length ?? 0;
  const shut = folded.has(id);
  return [
    renames(state, id),
    host.links.entry(item, id, no),
    {
      label: shut ? 'Unfold' : 'Fold',
      shortcut: KEYS.fold,
      icon: 'chev',
      action: () => {
        folded.fold(id, !shut);
      },
    },
    '-',
    ...order(state, id, 'lanes'),
    '-',
    deletion(state, 'Delete', [id], count ? `${counted(count)} to no swimlane` : undefined),
    ...state.offered(),
  ];
}

/** What is done with a part of the board, or with all that are selected where it is one of them. */
export function partMenu(shown: Shown, state: BoardState, id: string): MenuEntry[] {
  const { doc, selecting } = state;
  const sort = doc && sortOf(doc, id);
  if (!doc || !sort) {
    return [];
  }
  if (selecting.ids.length > 1 && selecting.on(id)) {
    const items = doc.items.filter(one => selecting.on(one.id));
    return [
      ...(items.length ? [...ways(state, items), '-' as const] : []),
      deletion(state, `Delete ${selecting.ids.length} Selected`, selecting.ids),
      ...state.offered(),
    ];
  }
  if (sort === 'column') {
    return columnMenu(shown, state, id);
  }
  const item = doc.items.find(one => one.id === id);
  return item ? itemMenu(shown, state, item) : laneMenu(shown, state, id);
}
/** The menu of the board as a whole, at a place of it where the pointer is over one. */
export const boardMenu = (state: BoardState, place?: Place): MenuEntry[] => [
  adds(state, 'Add Item', 'note', d => addItem(d, {}, place)),
  adds(state, 'Add Column', 'columns', d => addColumn(d)),
  adds(state, 'Add Swimlane', 'queue', d => addLane(d)),
  ...state.offered(),
];
