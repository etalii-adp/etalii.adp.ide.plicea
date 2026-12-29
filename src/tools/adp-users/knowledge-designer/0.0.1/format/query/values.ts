/* The values of a table, as text and as they are drawn. */

import type { DeepReadonly } from '../../../../../../core/platform/shapes';
import {
  type KnowledgeTableDocument,
  type TableProperty,
  type TableRow,
  type TableView,
  type TablePropertyKind,
  type TableCellKey,
  type TableCell,
  PROJECT,
} from '../../document';
import { nonEmpty, nth } from '../../../../../../core/platform/present';
import { isShortGuid } from '../../../../../../core/platform/ids';
export type Doc = DeepReadonly<KnowledgeTableDocument>;

export type Property = DeepReadonly<TableProperty>;

export type Row = DeepReadonly<TableRow>;

export type View = DeepReadonly<TableView>;

/* ---- what a row has for a property ---- */

/* what a row has for a property, as the table shows and changes it: a text, a number, a tick, or several: the ids of
   options, or the ids of rows */
export type TableValue = string | number | boolean | string[];

/* the key a cell holds the value of a property under, by the type of the property */
export const KEYS: Record<TablePropertyKind, TableCellKey> = {
  text: 'text',
  number: 'number',
  checkbox: 'checked',
  date: 'date',
  dateTime: 'dateTime',
  time: 'time',
  selection: 'option',
  multipleSelection: 'options',
  relation: 'rows',
  /* a rollup holds nothing: what it shows is fetched (rollup.ts) */
  rollup: 'text',
};

/* what a cell, or the condition of a filter, holds for a property of a type; a value under the key of another type
   is not one of this type, and shows as none */
/* whether a cell of a relation holds any number of rows or items, rather than one (TableProperty.limit) */
export const holdsMany = (property: DeepReadonly<Pick<TableProperty, 'type' | 'limit'>>): boolean =>
  property.limit !== 'one';

export const held = (cell: DeepReadonly<TableCell> | undefined, type: TablePropertyKind): TableValue | undefined => {
  if (!cell || type === 'rollup') {
    return undefined;
  }
  if (type === 'multipleSelection') {
    return cell.options?.map(one => one.option);
  }
  if (type === 'relation') {
    return cell.rows?.map(one => one.row);
  }
  return cell[KEYS[type]] as string | number | boolean | undefined;
};

/* what a row has for a property */
export const valueOf = (row: Row, property: Property): TableValue | undefined =>
  held(
    row.cells?.find(cell => cell.property === property.id),
    property.type,
  );

/* a value as the several it holds, and as a text */
export const listOf = (value: DeepReadonly<TableValue> | undefined): readonly string[] =>
  typeof value === 'object' ? value : value === undefined || value === false || value === '' ? [] : [String(value)];

export const textOf = (value: DeepReadonly<TableValue> | undefined): string =>
  typeof value === 'object' ? value.join(', ') : value === undefined || value === false ? '' : String(value);

/* no value: nothing, an empty text, no tick, or none of several */
export const isEmpty = (value: DeepReadonly<TableValue> | undefined): boolean =>
  value === undefined || value === '' || value === false || (typeof value === 'object' && !value.length);

/* the property that names the rows of a table, and what a row is called by it */
export const titleIn = (doc: Doc): Property | undefined => doc.properties.find(property => property.title);

export const titleOf = (doc: Doc, row: Row): string => {
  const title = titleIn(doc);
  return nonEmpty(title && textOf(valueOf(row, title))) ?? 'Untitled';
};

/* A row is linked with items of other documents (ide-links) by its id where that is a ShortGuid, as every row is given
   now (src/core/platform/ids.ts), or the id Link gave a row before ids were ShortGuids, ten of 0-9 and a-z, which Link
   reads padded (asShortGuid). The ids tables gave their rows by hand before (row1, smart-charging) are the same in many
   tables and documents without naming the same thing, so such a row is known to Link by its place, @ and its id, and
   takes a ShortGuid once it is linked; the table accepts no other (service/items/items.ts), so Link gives what it is
   linked with a new one where that holds an id of another shape. */
const LINKED_BEFORE = /^[0-9a-z]{10}$/;

export const linkedId = (id: string): boolean => isShortGuid(id) || LINKED_BEFORE.test(id);

export const keyOfRow = (row: { readonly id: string }): string => (linkedId(row.id) ? row.id : `@${row.id}`);

/* what an option of a property is called */
export const optionName = (property: Property, id: string): string =>
  property.options?.find(option => option.id === id)?.name ?? id;

/* What a table names outside itself, as it is called: a row of the table a relation names rows of, by its title, and
   an item of the project, by its name. Nothing for what is gone. */
export interface Named {
  /* a row of the table a relation names rows of, as the relation shows it (shownAs) */
  row: (property: Property, id: string) => string | undefined;
  /* an item of the project, by its name */
  item: (id: string) => string | undefined;
  /* an item of the document a relation names items of, by its id there, or the key Link knew it by */
  element?: (property: Property, id: string) => string | undefined;
  /* what a rollup shows for a row (rollup.ts), which no cell holds */
  rolled?: (property: Property, row: Row) => readonly string[];
}

/* for a table that is looked at by itself: it names nothing outside it */
export const UNNAMED: Named = { row: () => undefined, item: () => undefined };

/* a row of a table that a relation names, by its id, or by @ and its id as Link knew a row before it had an id */
export const rowNamed = (doc: Doc, id: string): Row | undefined =>
  doc.rows.find(one => one.id === id) ?? (id.startsWith('@') ? doc.rows.find(one => `@${one.id}` === id) : undefined);

/* What a row is shown and searched by where a relation names it: the property the relation says (TableProperty.shows)
   of the table the row is in, as it reads, or its title where it says none or that is empty. A rollup reads as rolled
   says, which works it out for a row of that table; without it, as nothing. */
export function shownAs(
  doc: Doc,
  shows: string | undefined,
  row: Row,
  rolled?: (property: Property, row: Row) => readonly string[],
): string {
  const property = shows === undefined ? undefined : doc.properties.find(one => one.id === shows);
  const said = !property
    ? []
    : property.type === 'rollup'
      ? (rolled?.(property, row) ?? [])
      : saidOf(doc, property, valueOf(row, property), UNNAMED);
  return said.join(', ') || titleOf(doc, row);
}

/** What an id a relation names is called: a row of this table as the relation shows it, an item of the project by
    its name, and a row of another table or an item of another document as named says; nothing for what is gone. */
export function relatedName(doc: Doc, property: Property, id: string, named: Named): string | undefined {
  if (!property.target) {
    const row = rowNamed(doc, id);
    return row && (named.row(property, id) ?? shownAs(doc, property.shows, row));
  }
  if (property.target === PROJECT) {
    return named.item(id);
  }
  return named.row(property, id) ?? named.element?.(property, id);
}

/* a value as it reads: an option by its name, a related row by its title and an item by its name; a tick reads as
   nothing */
export function saidOf(
  doc: Doc,
  property: Property,
  value: DeepReadonly<TableValue> | undefined,
  named: Named,
): string[] {
  switch (property.type) {
    case 'selection':
    case 'multipleSelection':
      return listOf(value).map(id => optionName(property, id));
    case 'relation':
      return listOf(value).flatMap(id => relatedName(doc, property, id, named) ?? []);
    case 'checkbox':
      return [];
    default:
      return [...listOf(value)];
  }
}

/* ---- the lines that are drawn ---- */

/* A sheet of more lines than this is drawn as the lines in sight and some beyond them, and the others as it is
   scrolled to them, as a long level of the Explorer is: nobody sees more than a screen of two thousand rows, and
   drawing them all takes seconds. A smaller sheet is drawn whole. */
export const DRAWN_WHOLE = 500;

const BEYOND = 40;

const STEP = 20;

/* The lines to draw of a sheet whose lines are each so tall, scrolled so far in a place so high: the first of them
   and the one after the last, in steps, and how tall the lines before and after them are together, which is left
   empty in their place. Nothing for a sheet that is drawn whole. */
export function drawnOf(
  talls: readonly number[],
  top: number,
  height: number,
): { first: number; last: number; before: number; after: number } | undefined {
  if (talls.length <= DRAWN_WHOLE) {
    return undefined;
  }
  let [from, to, y] = [-1, talls.length, 0];
  for (let at = 0; at < talls.length; at++) {
    if (y >= top + height) {
      to = at;
      break;
    }
    y += nth(talls, at);
    if (from < 0 && y > top) {
      from = at;
    }
  }
  /* scrolled past its end, the sheet shows its last lines */
  if (from < 0) {
    from = talls.length - 1;
  }
  const first = Math.max(0, Math.floor((from - BEYOND) / STEP) * STEP);
  const last = Math.min(talls.length, Math.ceil((to + BEYOND) / STEP) * STEP);
  const sum = (some: readonly number[]): number => some.reduce((all, one) => all + one, 0);
  return { first, last, before: sum(talls.slice(0, first)), after: sum(talls.slice(last)) };
}
