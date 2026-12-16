/* A rollup: what a row is given of the rows or items it names elsewhere, as Notion's rollup is. It fetches from a
   relation of the table (the rows it names), from a link (the items it names, and where they are rows of a knowledge
   table, those rows), or from the rows and items of other documents the row is linked with (ide-links: they share its
   id), or from the row itself. Of each it shows a property, its name, or its hierarchical name (the names of the rows
   it is under and its own, as "Europe / Germany / Berlin"), and of all of them together each value or a calculation, as the line
   under a column calculates. A rollup holds nothing and is fetched whenever the table shows: nothing is written. */
import {
  HIERARCHICAL_NAME,
  ITSELF,
  LINKED_ROWS,
  type KnowledgeTableDocument,
  type TableCell,
  type TableProperty,
  type TableRow,
} from '../document';
import type { DeepReadonly } from '../../../../core/client/common/tool/kit';
import type { Linked } from './linked';
import { calculated, calculationsOfValues, linkedId, saidOf, titleOf, valueOf, type Named } from './query';
import { asShortGuid } from '../../../../core/platform/ids';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;

/* What a rollup reaches beyond its table: the table a relation names rows of, the knowledge table of an item where it
   is one, the documents of the project with their linkable items, what a table names outside itself, and the item of
   this table. */
export interface Reach {
  related(property: Property): Doc | null | undefined;
  tableOf(item: string): Doc | null | undefined;
  readonly linked: Linked;
  named(item: string): Named;
  itemName(item: string): string | undefined;
  readonly own: string;
}

/* one thing a rollup fetched: a row of a knowledge table, with the item that holds that table, or an item that is no
   row, by its name */
type Fetched = { doc: Doc; item: string; row: Row } | { name: string };

/* a row of a table by the key Link knows it by: its id, or @ and its id */
const rowByKey = (doc: Doc, key: string): Row | undefined =>
  doc.rows.find(one => one.id === key || `@${one.id}` === key);

/* what a rollup fetches for a row, in the order it names them */
export function fetched(doc: Doc, rollup: Property, row: Row, reach: Reach): Fetched[] {
  if (!rollup.via) return [];
  if (rollup.via === LINKED_ROWS) return linkedWith(row, reach);
  if (rollup.via === ITSELF) return [{ doc, item: reach.own, row }];
  const via = doc.properties.find(one => one.id === rollup.via);
  if (!via) return [];
  const keys = valueOf(row, via);
  const named = typeof keys === 'object' ? keys : [];
  if (via.type === 'relation') {
    const other = reach.related(via);
    const item = via.target ?? reach.own;
    return other
      ? named.flatMap(id => other.rows.filter(one => one.id === id).map(found => ({ doc: other, item, row: found })))
      : [];
  }
  if (via.type !== 'link') return [];
  if (!via.target) return named.map(id => ({ name: reach.itemName(id) ?? id }));
  const target = via.target;
  const table = reach.tableOf(target);
  const items = reach.linked.find(one => one.itemId === target)?.items ?? [];
  return named.map((key): Fetched => {
    const found = table && rowByKey(table, key);
    if (table && found) return { doc: table, item: target, row: found };
    return { name: items.find(one => one.key === key)?.name ?? key };
  });
}

/* the rows and items of other documents a row is linked with: those that have its id, which only a row that Link gave
   an id has (linkedId) */
function linkedWith(row: Row, reach: Reach): Fetched[] {
  if (!linkedId(row.id)) return [];
  const id = asShortGuid(row.id);
  return reach.linked
    .filter(document => document.itemId !== reach.own)
    .flatMap(document =>
      document.items
        .filter(one => one.id !== undefined && asShortGuid(one.id) === id)
        .map((one): Fetched => {
          const table = reach.tableOf(document.itemId);
          const found = table && rowByKey(table, one.key);
          return table && found ? { doc: table, item: document.itemId, row: found } : { name: one.name };
        }),
    );
}

/* the property a rollup shows of a row it fetched: by its id in the one table it fetches from, and by its name (ignoring
   case) in each table rows are linked with */
const shownIn = (rollup: Property, doc: Doc): Property | undefined =>
  rollup.shows === undefined || rollup.shows === HIERARCHICAL_NAME
    ? undefined
    : rollup.via === LINKED_ROWS
      ? doc.properties.find(one => one.name.toLowerCase() === rollup.shows!.toLowerCase())
      : doc.properties.find(one => one.id === rollup.shows);

/* the property a rollup reads what it shows as, for what is shown of it and the calculations that suit it: the first
   of the rows it fetched that has it */
const readAs = (rollup: Property, all: readonly Fetched[]): Property | undefined => {
  for (const one of all) {
    const property = 'doc' in one ? shownIn(rollup, one.doc) : undefined;
    if (property) return property;
  }
  return undefined;
};

/* The texts a rollup shows for a row: each value of what it fetched, as it reads (an option by its name, a row by its
   title), or one text that is the calculation of them. */
export function rolledUp(doc: Doc, rollup: Property, row: Row, reach: Reach): string[] {
  const all = fetched(doc, rollup, row, reach);
  const as = readAs(rollup, all);
  if (rollup.calculate) {
    /* the values as rows of one property, of the type of what is shown, or the names as texts */
    const property: Property = as ?? { id: 'shown', name: rollup.name, type: 'text' };
    const rows = all.map((one, at): Row => ({ id: `${at}`, cells: cellOf(rollup, one, property) }));
    const result = calculated({ ...property, id: property.id }, rows, rollup.calculate);
    return result === undefined ? [] : [result];
  }
  return all.flatMap(one => {
    if (!('doc' in one)) return rollup.shows === undefined ? [one.name] : [];
    if (rollup.shows === undefined) return [titleOf(one.doc, one.row)];
    if (rollup.shows === HIERARCHICAL_NAME) return [hierarchicalName(one.doc, one.row)];
    const property = shownIn(rollup, one.doc);
    return property ? saidOf(one.doc, property, valueOf(one.row, property), reach.named(one.item)) : [];
  });
}

/* what a fetched row or item holds of the property a rollup calculates with, as a cell of it */
function cellOf(rollup: Property, one: Fetched, as: Property): DeepReadonly<TableCell>[] {
  if (!('doc' in one)) return rollup.shows === undefined ? [{ property: as.id, text: one.name }] : [];
  if (rollup.shows === undefined) return [{ property: as.id, text: titleOf(one.doc, one.row) }];
  if (rollup.shows === HIERARCHICAL_NAME) return [{ property: as.id, text: hierarchicalName(one.doc, one.row) }];
  const property = shownIn(rollup, one.doc);
  const cell = property && property.type === as.type && one.row.cells?.find(found => found.property === property.id);
  return cell ? [{ ...cell, property: as.id }] : [];
}

/* the calculations a rollup can make of what it shows, by the type of what it shows */
export const rollupCalculations = (doc: Doc, rollup: Property, reach: Reach): ReturnType<typeof calculationsOfValues> =>
  calculationsOfValues(showsType(doc, rollup, reach) ?? 'text');

/* the type of what a rollup shows, where it shows a property of the one table it fetches from */
function showsType(doc: Doc, rollup: Property, reach: Reach): TableProperty['type'] | undefined {
  if (rollup.shows === undefined || rollup.shows === HIERARCHICAL_NAME || rollup.via === LINKED_ROWS) return undefined;
  const table = sourceTable(doc, rollup, reach);
  return table?.properties.find(one => one.id === rollup.shows)?.type;
}

/* the one knowledge table a rollup fetches rows of: the one a relation names rows of, or the one a link names items
   of, or this table for the row itself; none for a link to items of the project or another document, and for linked
   rows */
export function sourceTable(doc: Doc, rollup: Pick<Property, 'via'>, reach: Reach): Doc | null | undefined {
  if (rollup.via === ITSELF) return doc;
  const via = doc.properties.find(one => one.id === rollup.via);
  if (via?.type === 'relation') return reach.related(via);
  if (via?.type === 'link' && via.target) return reach.tableOf(via.target);
  return undefined;
}

/* What a rollup can fetch from, each with what it is called: the relations and the links of the table, and the rows
   it is linked with, and the row itself. */
export const rollupSources = (doc: Doc): readonly (readonly [string, string])[] => [
  ...doc.properties
    .filter(one => one.type === 'relation' || one.type === 'link')
    .map(one => [one.id, one.name] as const),
  [LINKED_ROWS, 'The rows it is linked with'],
  [ITSELF, 'The row itself'],
];
/* What a rollup can show of what it fetches from the one table it fetches rows of: the name of each, or one of that
   table's properties by its id, or its hierarchical name; none to choose from (a property is named) for linked rows, and only the name for
   items that are no rows. */
export function rollupShows(
  doc: Doc,
  rollup: Pick<Property, 'via'>,
  reach: Reach,
): readonly (readonly [string, string])[] | null {
  if (rollup.via === LINKED_ROWS) return null;
  const table = sourceTable(doc, rollup, reach);
  return [
    ['', 'The name of each'],
    [HIERARCHICAL_NAME, 'Hierarchical Name'],
    ...(table?.properties.filter(one => !one.title && one.type !== 'rollup').map(one => [one.id, one.name] as const) ??
      []),
  ];
}

/** The hierarchical name of a row: the names of the rows it is under, by the relation of its table that says which row
    a row is under, from the top, and its own, between " / ", as "Europe / Germany / Berlin". A row that is under
    itself, by a loop of parents, stops where the loop begins. */
export function hierarchicalName(doc: Doc, row: Row): string {
  const parent = doc.properties.find(one => one.type === 'relation' && one.parent && !one.target);
  const names = [titleOf(doc, row)];
  const seen = new Set([row.id]);
  for (let at: Row | undefined = row; parent && at;) {
    const above = valueOf(at, parent);
    const id = typeof above === 'object' ? above[0] : undefined;
    at = id === undefined || seen.has(id) ? undefined : doc.rows.find(one => one.id === id);
    if (!at) break;
    seen.add(at.id);
    names.unshift(titleOf(doc, at));
  }
  return names.join(' / ');
}
