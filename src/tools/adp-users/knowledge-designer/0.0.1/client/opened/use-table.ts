/* What the sheet does: its cells, its keys, its selection and dragging a row. */
import type { Of, TableShown } from '../parts';
import { type DrawnTable, type Editing, ROW_TALL, type Row, SETTINGS, sumOf } from './drawn-table';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { looksOf, placeFrozen } from '../sheet/columns';
import { sheetKeys, start } from '../sheet/cells';
import { columnsIn } from '../../format/query';
import {
  type Collaborator,
  KEYS as SHORTCUTS,
  type KeyScope,
  usePresence,
} from '../../../../../../core/client/portal/tool/kit';
import type { Doc } from './relations';
import { rowLines } from '../sheet/rows';
import { addRow as newRow } from '../../format/operations/property-types';
import { nth } from '../../../../../../core/platform/present';
import { rolledUp } from '../rollup';
import { rowsIn } from '../../format/query/rows';
import { groupsIn, nestedIn } from '../../format/query/groups';

/* Whether the last press, before a context menu the press of the right button, was in a field that was being typed
   in: the press itself puts the focus in a field, so what had it is read before. There the browser's own menu opens, and anywhere else on a row its menu. */
let typing = false;

export const pressedIn = (event: MouseEvent): void => {
  const field = (event.target as Element | null)?.closest('input,textarea,[contenteditable="true"]');
  typing =
    !!field && field === document.activeElement && !(field instanceof HTMLInputElement && field.type === 'checkbox');
};

/* what Table shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useTable(shown: TableShown): DrawnTable {
  const { picked, pick, locked, add, act } = shown;
  /* what is of the window alone, and gone with it: what is searched for and whether its field shows, the editor that
     is open, the view that is being named, and the groups folded in a table that cannot be changed */
  const [search, find] = useState('');
  const [finding, seek] = useState(false);
  const [editing, edit] = useState<Editing | ''>('');
  const [naming, name] = useState('');
  const [folds, fold] = useState<readonly string[]>([]);
  /* and the property that is being named in its header, the one whose options are open under the bar, and the rows
     that are selected */
  const [renaming, rename] = useState('');
  const [opted, opt] = useState('');
  /* what the open editor's popup stands under: a selector in the table */
  const [from, fromAt] = useState(SETTINGS);
  const [ticked, tick] = useState<readonly string[]>([]);
  /* a frozen column stays as far from the left as the frozen ones before it are wide, which is known once it is drawn;
     the cell of a row that was added from the keys has the focus once the row is drawn; and a row that was added by
     the line under the rows is named next, so its name is typed in once it is drawn */
  const sheet = useRef<HTMLTableElement>(null);
  const wanted = useRef<{ row: string; column: string; edit?: boolean } | null>(null);
  const adding = useRef(false);
  /* a sheet of many lines draws those in sight: how far it is scrolled and how high its place is, as of when the
     lines that are drawn were last other ones; how tall its lines are, and how tall a row was found to be; and the
     row that was last brought in sight because it was picked */
  const [seen, see] = useState({ top: 0, height: innerHeight });
  const talls = useRef<readonly number[]>([]);
  const rowTall = useRef(ROW_TALL);
  const part = useRef<{ first: number; last: number } | undefined>(undefined);
  const shows = useRef('');
  useLayoutEffect(() => {
    placeFrozen(sheet.current);
    const scroller = sheet.current?.parentElement;
    const line = sheet.current?.querySelector<HTMLElement>('tbody > tr[data-el]');
    if (line?.offsetHeight) {
      rowTall.current = line.offsetHeight;
    }
    /* the row that is picked is brought in sight once, where it is not drawn: one that was added, or led to */
    if (scroller && part.current && shown.picked !== shows.current) {
      const at = lineOf.current(shown.picked);
      if (at >= 0) {
        const [from, to] = [sumOf(talls.current.slice(0, at)), sumOf(talls.current.slice(0, at + 1))];
        const under = sheet.current?.tFoot?.offsetHeight ?? 0;
        const over = sheet.current?.tHead?.offsetHeight ?? 0;
        if (from < scroller.scrollTop) {
          scroller.scrollTop = from;
        } else if (to + over + under > scroller.scrollTop + scroller.clientHeight) {
          scroller.scrollTop = to + over + under - scroller.clientHeight;
        }
      }
    }
    if (adding.current && shown.picked.startsWith('r.') && shown.picked !== shows.current) {
      adding.current = false;
      if (foldIn) {
        wanted.current = { row: shown.picked.slice(2), column: foldIn.id, edit: true };
      }
    }
    shows.current = shown.picked;
    const { row, column, edit } = wanted.current ?? {};
    const cell =
      row &&
      column &&
      sheet.current?.querySelector<HTMLElement>(
        `tr[data-el="r.${CSS.escape(row)}"] > td[data-col="${CSS.escape(column)}"]`,
      );
    if (!cell) {
      return;
    }
    wanted.current = null;
    cell.focus();
    if (edit) {
      start(cell);
    }
  });
  const lineOf = useRef<(element: string) => number>(() => -1);
  /* A table shared with others (spec 102): this page draws again whenever what the others do changes, tells them what
     it has picked and how far it is scrolled, and scrolls as far as the one it follows. A page that is scrolled by
     its person follows no one. */
  const { together } = shown;
  const shared = usePresence(together, shown.item.id);
  useEffect(() => {
    if (shared) {
      together?.report({ selection: picked ? [picked] : [] });
    }
  }, [picked, !!shared]);
  const followed = shared?.following?.view;
  useEffect(() => {
    const scroller = sheet.current?.parentElement;
    if (!followed || !scroller) {
      return;
    }
    scroller.scrollLeft = followed.x;
    scroller.scrollTop = followed.y;
  }, [followed?.x, followed?.y]);
  const doc = shown.doc;
  const view = doc?.views[shown.view];
  if (!doc || !view) {
    return { stop: 0 as const };
  }
  const of: Of = { shown, doc, view };
  const properties = columnsIn(doc, view);
  const found = rowsIn(doc, view, search, {
    ...shown.names,
    rolled: (property, row) => rolledUp(doc, property, row, shown.reach),
  });
  const groups = groupsIn(doc, view, found, shown.names);
  const by = doc.properties.find(property => property.id === view.groupBy);
  /* a view grouped by the parent relation nests its rows: what is folded is kept with the view, and in a table that
     cannot be changed with the window */
  const nested = nestedIn(
    doc,
    view,
    found,
    locked ? folds.filter(one => one.startsWith(`${view.id}/`)).map(one => one.slice(view.id.length + 1)) : undefined,
  );
  /* the rows that show: all that were found, those that are not under a folded row, or those of the groups that
     show, each once */
  const rows = nested
    ? nested.map(one => one.row)
    : groups
      ? [...new Set(groups.filter(group => group.shows).flatMap(group => group.rows))]
      : found;
  /* the cell a row has its fold in: the one of its title, or the first where the view does not show the title */
  const foldIn = properties.find(property => property.title) ?? properties[0];
  /* the rows a nested row stands among: those under the same row, in the order they show */
  const beside = (at: number): readonly Row[] => {
    if (!nested) {
      return [];
    }
    const depth = nth(nested, at).depth;
    let [from, to] = [at, at];
    while (from > 0 && nth(nested, from - 1).depth >= depth) {
      from--;
    }
    while (to < nested.length - 1 && nth(nested, to + 1).depth >= depth) {
      to++;
    }
    return nested
      .slice(from, to + 1)
      .filter(one => one.depth === depth)
      .map(one => one.row);
  };
  const look = looksOf(view, properties);
  /* the rows the others have picked, each with the first who has */
  const pickedBy = new Map<string, Collaborator>();
  for (const other of shared?.others ?? []) {
    for (const one of other.selection) {
      if (!pickedBy.has(one)) {
        pickedBy.set(one, other);
      }
    }
  }
  /* one thing is open under the bar at a time: an editor of the view, or the options of a selection */
  const options = locked ? undefined : doc.properties.find(property => property.id === opted && property.options);
  const open = locked ? '' : options ? 'options' : editing;
  const editWith = (editor: Editing | '', at = SETTINGS): void => {
    opt('');
    fromAt(at);
    edit(editor);
  };
  const header = (property: string): string => `thead [data-col="${CSS.escape(property)}"]`;
  /* the rows that are selected, of those that show; one that is gone or out of sight is not selected any more */
  const ticks = new Set(ticked);
  const selected = locked ? [] : rows.filter(row => ticks.has(row.id)).map(row => row.id);
  const chosen = new Set(selected);
  const select = (ids: readonly string[], on: boolean): void => {
    tick(on ? [...new Set([...selected, ...ids])] : selected.filter(id => !ids.includes(id)));
  };
  /* a row that is added: the one the table did not have */
  const madeIn = (after: Doc): string => after.rows.find(row => !doc.rows.some(was => was.id === row.id))?.id ?? '';
  /* the context menu of a row, anywhere on it: the menu of its handle (rowLines), on the row picked; in a field that is
     being typed in the browser's own */
  const rowMenu = (event: MouseEvent, row: Row, among: readonly Row[]): void => {
    if (typing) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (picked !== `r.${row.id}`) {
      pick(`r.${row.id}`);
    }
    shown.host.shell.menu(rowLines(of, row, among), event.clientX, event.clientY);
  };
  /* The keys of the sheet (keys.ts): Delete of the rows that are ticked, and otherwise those of the menu of the row
     that is picked where no group holds it; and besides them the keys that move through it, edit a cell (Enter, F2),
     and add a row under the one of a cell (Shift+Enter), where no sort places it. */
  const keys: KeyScope = {
    commands: () => {
      if (locked) {
        return [];
      }
      if (selected.length) {
        return [
          {
            label: 'Delete',
            shortcut: SHORTCUTS.remove,
            action: () => {
              shown.remove(selected);
            },
          },
        ];
      }
      const row = !by && picked.startsWith('r.') ? rows.find(one => `r.${one.id}` === picked) : undefined;
      return row ? rowLines(of, row, rows) : [];
    },
    fields: true,
    keys: event =>
      !locked &&
      sheetKeys(event, {
        addUnder: (row, column, group) => {
          act(
            /* in a group the row gets the value that puts it there, and where a sort gives the order no place */
            table =>
              newRow(table, {
                after: view.sorts?.length ? undefined : row,
                group: by && group !== undefined ? { property: by.id, key: group } : undefined,
              }),
            after => {
              wanted.current = { row: madeIn(after), column };
              return `r.${madeIn(after)}`;
            },
          );
        },
      }),
  };
  /* The lines of the sheet between its headers and what is under it: the rows, and in a view with groups the heading
     of each group, its rows, its line for a new row and its line of calculations. Each is drawn when it is in
     sight, or near it. */
  const tall = rowTall.current;
  /* the context menu of the table: Collaborate, where the page offers it; in a field the browser's own */
  const onContextMenu = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (target?.closest('input,textarea,select,[contenteditable="true"]')) {
      return;
    }
    const entry = together?.offer();
    if (!entry) {
      return;
    }
    event.preventDefault();
    shown.host.shell.menu([entry], event.clientX, event.clientY);
  };
  return {
    stop: 1 as const,
    shown,
    picked,
    pick,
    locked,
    add,
    act,
    search,
    find,
    finding,
    seek,
    edit,
    naming,
    name,
    folds,
    fold,
    renaming,
    rename,
    opt,
    from,
    fromAt,
    tick,
    sheet,
    wanted,
    adding,
    seen,
    see,
    talls,
    part,
    lineOf,
    together,
    shared,
    doc,
    view,
    of,
    properties,
    groups,
    by,
    nested,
    rows,
    foldIn,
    beside,
    look,
    pickedBy,
    options,
    open,
    editWith,
    header,
    selected,
    chosen,
    select,
    madeIn,
    rowMenu,
    keys,
    tall,
    onContextMenu,
  };
}
