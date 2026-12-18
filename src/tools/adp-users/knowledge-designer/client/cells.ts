/* What the template cells.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { DeepReadonly, Item } from '../../../../core/client/common/tool/kit';
import type { TableProperty, TableRow } from '../document';
import type { VNode } from 'preact';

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
  icon?: VNode;
}

/* what opens the list of a cell, by the element of the cell that opens it: a key on the cell opens it too */
const openers = new WeakMap<Element, () => void>();

export const opens =
  (open: (from: HTMLElement) => void) =>
  (from: HTMLElement | null): void => {
    if (from) openers.set(from, () => open(from));
  };

/* the cell an element is in, which has the focus of the grid when nothing in it is edited */
export const cellOf = (from: Element | null): HTMLElement | null => from?.closest<HTMLElement>('td') ?? null;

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
  while (other && !(other instanceof HTMLElement && other.dataset.el?.startsWith('r.')))
    other = step > 0 ? other.nextElementSibling : other.previousElementSibling;
  return other instanceof HTMLElement ? other : undefined;
}

const cellsOf = (line: Element): HTMLElement[] => [...line.querySelectorAll<HTMLElement>(':scope > td[data-col]')];

/* The cell beside one: in its row, and where the row ends in the row after it, or before it. */
function cellBeside(cell: HTMLElement, line: HTMLElement, step: 1 | -1): HTMLElement | undefined {
  const cells = cellsOf(line);
  const beside = cells[cells.indexOf(cell) + step];
  if (beside) return beside;
  const other = rowBeside(line, step);
  return other && cellsOf(other).at(step > 0 ? 0 : -1);
}

/* A text that wraps is as high as its lines, where the browser does not size a field to what it holds itself */
export function fitHeight(field: HTMLTextAreaElement | HTMLInputElement | null): void {
  if (!(field instanceof HTMLTextAreaElement)) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}

/* An edit of a cell is started: its field is typed in with what it holds selected, its box is ticked, its list
   opens. */
export function start(cell: HTMLElement): void {
  const field = cell.querySelector<HTMLElement>('input:not(.km-tick), textarea, select, .km-many');
  if (!field || field.matches(':disabled, [aria-disabled="true"]')) return;
  const open = openers.get(field);
  if (open) open();
  else if (field instanceof HTMLInputElement && field.type === 'checkbox') field.click();
  else {
    field.focus();
    if ((field instanceof HTMLInputElement && field.type !== 'date') || field instanceof HTMLTextAreaElement)
      field.select();
  }
}

/* The keys of the sheet. On a cell: the arrows move to the cell beside, above and under it, Enter starts an edit,
   Shift+Enter adds a row under the row of the cell, and Delete deletes the rows that are selected. In a field of a
   cell the keys are the field's, which goes back to its cell on Enter and Escape. Tab goes to the next cell, and
   Shift+Tab to the one before, from a cell and from a field, which keeps what was typed. */
export function sheetKeys(
  event: KeyboardEvent,
  does: { addUnder: (row: string, column: string, group?: string) => void; deleteSelected: () => boolean },
): void {
  const place = placeOf(event.target as Element);
  if (!place) return;
  const { cell, line } = place;
  const to = (other: HTMLElement | null | undefined): void => {
    if (!other) return;
    event.preventDefault();
    other.focus();
  };
  if (event.key === 'Tab') return to(cellBeside(cell, line, event.shiftKey ? -1 : 1));
  if (event.target !== cell) return;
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
      event.preventDefault();
      if (event.shiftKey) does.addUnder(line.dataset.el?.slice(2) ?? '', cell.dataset.col ?? '', line.dataset.in);
      else start(cell);
      return;
    case 'Delete':
      if (does.deleteSelected()) event.preventDefault();
      return;
  }
}

/* the items of the project a link of a table can name: every one that is in a level, but the table itself */
export const linkableFrom = (items: readonly Item[], table: Item): Item[] =>
  items.filter(other => other !== table && !!other.parent);
