/* What the template cells.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { type Dispatch, type StateUpdater, useState } from 'preact/hooks';
import type { Doc } from './columns';
import {
  type DeepReadonly,
  type Item,
  KEYS,
  type LinkableDocument,
  pressed,
} from '../../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument, TableProperty, TableRow } from '../../document';
import type { Outcome } from '../../format/operations/views-and-filters';
import type { ComponentChild } from 'preact';
import type { TableShown, Related } from '../parts';
import { type TableValue, valueOf } from '../../format/query/values';

export type Property = DeepReadonly<TableProperty>;

export type Row = DeepReadonly<TableRow>;

/* the key Link gives a document as an item of its own, which a relation does not name */
export const ITSELF = '@';

/* ---- the list under a cell ---- */

/* one line of the list: what it chooses, what it is called, and how it is drawn: as the tag of an option in its
   colour, or with the sign of an item */
export interface Choice {
  id: string;
  label: string;
  colour?: string;
  icon?: ComponentChild;
}

/* what opens the list of a cell, by the element of the cell that opens it: a key on the cell opens it too */
const openers = new WeakMap<Element, () => void>();

export const opens =
  (open: (from: HTMLElement) => void) =>
  (from: HTMLElement | null): void => {
    if (from) {
      openers.set(from, () => {
        open(from);
      });
    }
  };

/* the cell an element is in, which has the focus of the grid when nothing in it is edited */
export const cellOf = (from: Element | null): HTMLElement | null => from?.closest<HTMLElement>('td') ?? null;

/* the focus of the grid is its cell's, not that of what the cell shows */
export const toCell = (event: FocusEvent): void => cellOf(event.currentTarget as Element)?.focus();

export const LINK_LOST = 'The document of this item is not found';

/* ---- a date and a time ---- */

export const OFFSET = /(Z|[+-]\d{2}:\d{2})$/;

const two = (number: number): string => String(number).padStart(2, '0');

/* how far the clock of this computer is from UTC now, as ISO 8601 writes it */
function offsetHere(): string {
  const minutes = -new Date().getTimezoneOffset();
  const [hours, rest] = [Math.floor(Math.abs(minutes) / 60), Math.abs(minutes) % 60];
  return `${minutes < 0 ? '-' : '+'}${two(hours)}:${two(rest)}`;
}

/* A date and a time is kept "with its offset, as entered": the field shows the day and the time as they are written,
   and what is typed gets the offset the value had, or the one of this computer where it had none. */
export const momentOf = (typed: string, was: string): string =>
  typed && `${typed}${typed.length === 16 ? ':00' : ''}${OFFSET.exec(was)?.[0] ?? offsetHere()}`;

/* ---- the keys of the sheet ---- */

/* the cell of a row of the sheet an element is in, with its row: nothing in a heading, in the line for a new row and
   in the line of the calculations */
function placeOf(from: Element | null): { cell: HTMLElement; line: HTMLElement } | undefined {
  const cell = from?.closest<HTMLElement>('td[data-col]');
  const line = cell?.parentElement;
  return cell && line?.dataset.el?.startsWith('r.') ? { cell, line } : undefined;
}

/* the row of the sheet before or after one, past the headings and the lines between the rows */
function rowBeside(line: Element, step: 1 | -1): HTMLElement | undefined {
  let other = step > 0 ? line.nextElementSibling : line.previousElementSibling;
  while (other && !(other instanceof HTMLElement && other.dataset.el?.startsWith('r.'))) {
    other = step > 0 ? other.nextElementSibling : other.previousElementSibling;
  }
  return other instanceof HTMLElement ? other : undefined;
}

const cellsOf = (line: Element): HTMLElement[] => [...line.querySelectorAll<HTMLElement>(':scope > td[data-col]')];

/* The cell beside one: in its row, and where the row ends in the row after it, or before it. */
function cellBeside(cell: HTMLElement, line: HTMLElement, step: 1 | -1): HTMLElement | undefined {
  const cells = cellsOf(line);
  const beside = cells[cells.indexOf(cell) + step];
  if (beside) {
    return beside;
  }
  const other = rowBeside(line, step);
  return other && cellsOf(other).at(step > 0 ? 0 : -1);
}

/* A text that wraps is as high as its lines, where the browser does not size a field to what it holds itself */
export function fitHeight(field: HTMLTextAreaElement | HTMLInputElement | null): void {
  if (!(field instanceof HTMLTextAreaElement)) {
    return;
  }
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}

/* An edit of a cell is started: its field is typed in with what it holds selected, its box is ticked, its list
   opens. */
export function start(cell: HTMLElement): void {
  const field = cell.querySelector<HTMLElement>('input:not(.km-tick), textarea, select, .km-many');
  if (!field || field.matches(':disabled, [aria-disabled="true"]')) {
    return;
  }
  const open = openers.get(field);
  if (open) {
    open();
  } else if (field instanceof HTMLInputElement && field.type === 'checkbox') {
    field.click();
  } else {
    field.focus();
    if ((field instanceof HTMLInputElement && field.type !== 'date') || field instanceof HTMLTextAreaElement) {
      field.select();
    }
  }
}

/* The keys of the sheet. On a cell: the arrows move to the cell beside, above and under it, Enter and the key of
   Rename (F2) start an edit, and Shift+Enter adds a row under the row of the cell; Delete is a command of the rows'
   menu (opened.ts). In a field of a
   cell the keys are the field's, which goes back to its cell on Enter and Escape. Tab goes to the next cell, and
   Shift+Tab to the one before, from a cell and from a field, which keeps what was typed. */
export function sheetKeys(
  event: KeyboardEvent,
  does: { addUnder: (row: string, column: string, group?: string) => void },
): boolean {
  const place = placeOf(event.target as Element);
  if (!place || event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }
  const { cell, line } = place;
  const to = (other: HTMLElement | null | undefined): boolean => {
    if (!other) {
      return false;
    }
    other.focus();
    return true;
  };
  if (event.key === 'Tab') {
    return to(cellBeside(cell, line, event.shiftKey ? -1 : 1));
  }
  if (event.target !== cell) {
    return false;
  }
  const under = (step: 1 | -1): HTMLElement | null | undefined =>
    rowBeside(line, step)?.querySelector<HTMLElement>(`:scope > td[data-col="${CSS.escape(cell.dataset.col ?? '')}"]`);
  switch (event.key) {
    case 'ArrowLeft':
      return to(cellsOf(line)[cellsOf(line).indexOf(cell) - 1]);
    case 'ArrowRight':
      return to(cellsOf(line)[cellsOf(line).indexOf(cell) + 1]);
    case 'ArrowUp':
      return to(under(-1));
    case 'ArrowDown':
      return to(under(1));
    case 'Enter':
      if (event.shiftKey) {
        does.addUnder(line.dataset.el?.slice(2) ?? '', cell.dataset.col ?? '', line.dataset.in);
      } else {
        start(cell);
      }
      return true;
  }
  /* the key that renames, as F2, types into the cell as well */
  if (!pressed(event, KEYS.rename)) {
    return false;
  }
  start(cell);
  return true;
}

/* the items of the project a link of a table can name: every one that is in a level, but the table itself */
export const linkableFrom = (items: readonly Item[], table: Item): Item[] =>
  items.filter(other => other !== table && !!other.parent);

/* what Picker is drawn with (usePicker) */
export interface DrawnPicker {
  query: string;
  ask: Dispatch<StateUpdater<string>>;
  mark: Dispatch<StateUpdater<number>>;
  ticked: readonly string[];
  offered: ReadonlyArray<{ kind: 'none' } | { kind: 'line'; line: Choice } | { kind: 'make' }>;
  marked: number;
  take: (one: { kind: 'none' } | { kind: 'line'; line: Choice } | { kind: 'make' } | undefined) => void;
  many: boolean;
  asks: string;
  none: string | undefined;
  done: () => void;
}

/* what Picker shows and what its events do, worked out before it is drawn */
export function usePicker({
  lines,
  holds,
  many,
  asks,
  none,
  choose,
  make,
  done,
}: {
  lines: readonly Choice[];
  /* what the cell holds */
  holds: readonly string[];
  many: boolean;
  /* what the search says while it is empty */
  asks: string;
  /* what the line that leaves the cell empty is called, where the list has one */
  none?: string | undefined;
  choose: (id: string, on: boolean) => void;
  /* makes what was typed, and answers what it made of it; without it, the list makes nothing */
  make?: ((name: string) => Choice | undefined) | undefined;
  done: () => void;
}): DrawnPicker {
  const [query, ask] = useState('');
  const [at, mark] = useState(0);
  const [ticked, tick] = useState(holds);
  const [made, add] = useState<readonly Choice[]>([]);
  const asked = query.trim().toLowerCase();
  /* what was made here is among the lines once its table is drawn with it */
  const every = [...lines, ...made.filter(one => !lines.some(line => line.id === one.id))];
  const found = every.filter(line => line.label.toLowerCase().includes(asked));
  const exact = every.some(line => line.label.trim().toLowerCase() === asked);
  /* the lines as they stand under the search: the one that empties the cell, those that were found, the one that makes */
  const offered: ReadonlyArray<{ kind: 'none' } | { kind: 'line'; line: Choice } | { kind: 'make' }> = [
    ...(none && !asked && ticked.length ? [{ kind: 'none' as const }] : []),
    ...found.map(line => ({ kind: 'line' as const, line })),
    ...(make && asked && !exact ? [{ kind: 'make' as const }] : []),
  ];
  const marked = Math.min(at, offered.length - 1);
  const take = (one: (typeof offered)[number] | undefined): void => {
    if (!one) {
      return;
    }
    if (one.kind === 'none') {
      for (const id of ticked) {
        choose(id, false);
      }
      done();
    } else if (one.kind === 'make') {
      const line = make?.(query.trim());
      if (!line) {
        return;
      }
      if (!many) {
        done();
        return;
      }
      add([...made, line]);
      tick([...ticked, line.id]);
      ask('');
    } else {
      const on = !ticked.includes(one.line.id);
      if (many || on) {
        choose(one.line.id, on);
      }
      if (!many) {
        done();
        return;
      }
      tick(on ? [...ticked, one.line.id] : ticked.filter(id => id !== one.line.id));
    }
  };
  return { query, ask, mark, ticked, offered, marked, take, many, asks, none, done };
}

/* what RelatedRows shows and what its events do, worked out before it is drawn */
export function useRelatedRows({
  shown,
  property,
  related,
  ids,
}: {
  shown: TableShown;
  property: Property;
  related: Related;
  ids: readonly string[];
}): {
  item: Item | undefined;
  doc: Doc | null | undefined;
  lost: string;
  shown: TableShown;
  property: Property;
  ids: readonly string[];
} {
  const { item, doc } = related;
  const lost = item ? `Not found in ${item.name}` : 'The table of this row is not found';
  return { item, doc, lost, shown, property, ids };
}

/* what Elements shows and what its events do, worked out before it is drawn */
export function useElements({
  shown,
  property,
  keys,
}: {
  shown: TableShown;
  property: Property;
  keys: readonly string[];
}): {
  document: LinkableDocument | undefined;
  item: Item | undefined;
  shown: TableShown;
  property: Property;
  keys: readonly string[];
} {
  const document = shown.linked.find(one => one.itemId === property.target);
  const item = property.target ? shown.named(property.target) : undefined;
  return { document, item, shown, property, keys };
}

/* what Cell is drawn with (useCell) */
export interface DrawnCell {
  shown: TableShown;
  property: Property;
  row: Row;
  wraps: boolean | undefined;
  locked: boolean;
  named: (link: string | undefined) => Item | undefined;
  open: (item: Item, element?: string) => void;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => boolean;
  value: TableValue | undefined;
  on: string[];
  mark: { 'data-c': string; 'aria-label': string; disabled: boolean };
  typed: (
    shows: string,
    keep: (typed: string) => boolean,
  ) => { value: string; onKeyDown: (event: KeyboardEvent) => void; onChange: (event: Event) => void };
}

/* what Cell shows and what its events do, worked out before it is drawn */
export function useCell({
  shown,
  property,
  row,
  wraps,
}: {
  shown: TableShown;
  property: Property;
  row: Row;
  /* the view wraps the column: a text goes on in a next line where it is longer than the column is wide */
  wraps?: boolean;
}): DrawnCell {
  const { locked, named, open } = shown;
  /* an operation that is done, or refused with the reason */
  const act = shown.does;
  const value = valueOf(row, property);
  const on = [row.id];
  const mark = { 'data-c': property.id, 'aria-label': property.name, disabled: locked };
  /* a field that is typed in: what it shows, and what keeps what was typed */
  const typed = (
    shows: string,
    keep: (typed: string) => boolean,
  ): { value: string; onKeyDown: (event: KeyboardEvent) => void; onChange: (event: Event) => void } => ({
    value: shows,
    onKeyDown: (event: KeyboardEvent) => {
      const field = event.currentTarget as HTMLInputElement;
      if (event.key === 'Enter') {
        event.preventDefault();
        cellOf(field)?.focus();
      } else if (event.key === 'Escape') {
        event.stopPropagation();
        field.value = shows;
        cellOf(field)?.focus();
      }
    },
    onChange: (event: Event) => {
      const field = event.currentTarget as HTMLInputElement;
      if (field.value.trim() !== shows && !keep(field.value.trim())) {
        field.value = shows;
      }
    },
  });
  return { shown, property, row, wraps, locked, named, open, act, value, on, mark, typed };
}
