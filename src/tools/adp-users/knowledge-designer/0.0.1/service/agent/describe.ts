/* What the agent is told of a knowledge table, and the arguments its functions take for a relation, a rollup and a
   value. */
import { type Args, type Doc, type Table, cellText, propertyAt } from './parts';
import { viewText } from './view-parts';
import {
  CALCULATIONS,
  HIERARCHICAL_NAME,
  ITSELF,
  LINKED_ROWS,
  PROJECT,
  type TableCalculation,
  type TableProperty,
} from '../../document';
import { textArg } from '../../../../../../core/platform/service/agent-kit';
import { holdsMany, titleOf } from '../../format/query/values';

/* the most rows the table in words lists */
const MOST_ROWS = 500;

/* the table in words */
export function describe(doc: Doc): string {
  const { table } = doc;
  const lines = [`Properties (${table.properties.length}):`];
  for (const property of table.properties) {
    const options = property.options?.length
      ? `; options: ${property.options.map(option => `"${option.name}" (${option.colour ?? 'default'})`).join(', ')}`
      : '';
    const target =
      property.type === 'relation'
        ? relationText(table, property)
        : property.type === 'rollup'
          ? rollupText(table, property)
          : '';
    lines.push(
      `- "${property.name}" (id ${property.id}), ${property.type}${property.title ? ', names each row' : ''}${target}${options}`,
    );
  }
  lines.push(
    '',
    `Views (${table.views.length}), each with how it shows the table:`,
    ...table.views.map(view => `- ${viewText(table, view)}`),
  );
  lines.push('', `Rows (${table.rows.length}), each with what it holds:`);
  for (const row of table.rows.slice(0, MOST_ROWS)) {
    const cells = table.properties
      .filter(property => !property.title)
      .flatMap(property => {
        const said = cellText(table, row, property);
        return said === undefined ? [] : [`${property.name}: ${said}`];
      });
    lines.push(`- "${titleOf(table, row)}" (id ${row.id})${cells.length ? ': ' + cells.join('; ') : ''}`);
  }
  if (table.rows.length > MOST_ROWS) {
    lines.push(`… and ${table.rows.length - MOST_ROWS} rows more.`);
  }
  return lines.join('\n');
}

/* what a relation names, how many a cell holds and what a row is shown by, in words */
export function relationText(table: Table, property: TableProperty): string {
  const holds = holdsMany(property) ? ', holds any number' : ', holds one';
  const names = !property.target
    ? 'rows of this table'
    : property.target === PROJECT
      ? 'items of the project (by their ids)'
      : `rows or items of the document of item ${property.target} (by their ids, as find_items lists them)`;
  const by = property.shows
    ? `, shown by ${property.target ? `property ${property.shows}` : `"${table.properties.find(one => one.id === property.shows)?.name ?? property.shows}"`}`
    : '';
  return `; ${names}${holds}${by}`;
}
/* What a relation is told: what it names, how many a cell holds and what a row is shown by. own is this table's item,
   was what the relation names now. A property of this table is found by its name too. */
export function relationArgs(
  table: Table,
  args: Args,
  own: string,
  was?: string,
): { target?: string | undefined; limit?: 'one' | undefined; shows?: string | undefined } {
  const given = typeof args.target === 'string' ? args.target.trim() : undefined;
  const holds = typeof args.holds === 'string' ? args.holds : undefined;
  const shows = typeof args.shows === 'string' ? args.shows.trim() : undefined;
  const target = given === undefined ? was : given && given !== own ? given : undefined;
  return {
    ...(given !== undefined ? { target } : {}),
    ...(holds !== undefined ? { limit: holds === 'one' ? ('one' as const) : undefined } : {}),
    ...(shows !== undefined ? { shows: shows && !target ? propertyAt(table, shows).id : shows || undefined } : {}),
  };
}

/* what a rollup fetches and shows, in words */
export function rollupText(table: Table, property: TableProperty): string {
  const via =
    property.via === LINKED_ROWS
      ? 'the rows and items each row is linked with'
      : property.via === ITSELF
        ? 'the row itself'
        : property.via
          ? `"${table.properties.find(one => one.id === property.via)?.name ?? property.via}"`
          : 'nothing yet';
  const shows =
    property.shows === HIERARCHICAL_NAME
      ? `the hierarchical name of each (the names of the rows it is under, then its own, between " / ", each named by ${property.nameFrom ? `property ${property.nameFrom}` : 'its title'})`
      : property.shows
        ? `property ${property.shows}`
        : 'the name of each';
  const calculate = property.calculate ? `, calculated as ${property.calculate}` : ', each value';
  return `; fetched from ${via}, showing ${shows}${calculate} (never set)`;
}
/* what a rollup is told: the relation it fetches through, by its name or id, or "linked" */
export function rollupArgs(
  table: Table,
  args: Args,
  was?: TableProperty,
): { via?: string; shows?: string; nameFrom?: string; calculate?: TableCalculation | '' } {
  const via = textArg(args, 'via', true);
  const shows = typeof args.shows === 'string' ? args.shows : undefined;
  const nameFrom = typeof args.name_from === 'string' ? args.name_from.trim() : undefined;
  /* what names a row is a property of this table, found by its name too, where the rows are of this table */
  const from = via || was?.via;
  const fetched =
    from && from !== ITSELF && from !== LINKED_ROWS
      ? table.properties.find(one => one.id === from || one.name.toLowerCase() === from.toLowerCase())
      : undefined;
  const here = from === ITSELF || (!!fetched && !fetched.target);
  const calculate = typeof args.calculate === 'string' ? (args.calculate as TableCalculation | '') : undefined;
  return {
    ...(via ? { via: via === LINKED_ROWS || via === ITSELF ? via : propertyAt(table, via).id } : {}),
    ...(shows !== undefined ? { shows } : {}),
    ...(nameFrom !== undefined ? { nameFrom: nameFrom && here ? propertyAt(table, nameFrom).id : nameFrom } : {}),
    ...(calculate !== undefined ? { calculate } : {}),
  };
}
export const VIA = {
  type: 'string',
  description:
    'For a rollup: the relation of this table it fetches through (its name or id), "linked" for the rows and items of other documents each row is linked with, or "itself" for the row itself.',
} as const;
export const SHOWS = {
  type: 'string',
  description:
    'For a relation: the property a row it names is shown and searched by, a rollup too (of this table: its name or id; of another knowledge table: its id there); empty: the title. For a rollup: what it shows of each row it fetches. Through a relation to a knowledge table: the id of a property of that table. From linked rows: the name of a property they have. "/": the hierarchical name of each, the names of all the rows it is under (up the relation it fetches through where that is one of its own table, else the relation of its table that nests the rows) and its own, each named as nameFrom says, between " / ", as "Europe / Germany / Berlin"; with via "itself", or via the relation of this table that says which row a row is under, this is that of the row itself, its own name last. Empty: the name of each.',
} as const;
export const TARGET = {
  type: 'string',
  description:
    'For a relation: what it names. Empty: the rows of this table. The id of the item of another knowledge table: its rows. The id of the item of another document: its items, by their ids (as find_items lists them). "project": the items of the project, by their ids.',
} as const;
export const HOLDS = {
  type: 'string',
  enum: ['one', 'any'],
  description: 'For a relation: whether a cell holds one row or item, or any number (any, unless this says otherwise).',
} as const;
export const NAME_FROM = {
  type: 'string',
  description:
    'For a rollup that shows "/": the property each row in the hierarchical name is named by, any property (a relation and a rollup too) of the table it fetches rows of (of this table: its name or id; of another: its id there). Empty: the title.',
} as const;
export const CALCULATE = {
  type: 'string',
  enum: [...CALCULATIONS, ''],
  description: 'For a rollup: a calculation of what it shows, as under a column; empty shows each value.',
} as const;
export const VALUE = {
  type: 'string',
  description:
    'What the cell holds, as the property reads it: a text; a number; "yes" or "no"; a date as 2026-12-31; a date and time as 2026-12-31T09:00:00Z; a time as 09:00; the name of an option (made where it has none); a row by its title; a row or item by its id (of a relation that names rows or items of another document or of the project, as find_items lists it). Empty empties it.',
} as const;
export const VALUES = {
  type: 'array',
  items: { type: 'string' },
  description: 'For a multiple selection or a relation: every option name, row or item it holds, in place of value.',
} as const;
