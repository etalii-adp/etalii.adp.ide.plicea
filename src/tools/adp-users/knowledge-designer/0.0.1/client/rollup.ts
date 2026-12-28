/* A rollup: what a row is given of the rows or items it names elsewhere, as Notion's rollup is. It fetches from a
   relation of the table (the rows of a knowledge table it names, or the items of another document or of the project
   it names, by their names), or from the rows and items of other documents the row is linked with (ide-links: they share its
   id), or from the row itself. Of each it shows a property, its name, or its hierarchical name (the names of the rows
   it is under and its own, as "Europe / Germany / Berlin"), and of all of them together each value or a calculation, as the line
   under a column calculates. A rollup holds nothing and is fetched whenever the table shows: nothing is written. */
import {
  HIERARCHICAL_NAME,
  ITSELF,
  LINKED_ROWS,
  PROJECT,
  type KnowledgeTableDocument,
  type TableCell,
  type TableProperty,
  type TableRow,
} from '../document';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import { type Linked, itemNamed } from './linked';
import { calculated, calculationsOfValues } from '../format/query';
import { asShortGuid } from '../../../../../core/platform/ids';
import { present } from '../../../../../core/platform/present';
import { linkedId, rowNamed, saidOf, titleOf, valueOf, type Named } from '../format/query/values';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;

/* What a rollup reaches beyond its table: the table a relation names rows of, the knowledge table of an item where it
   is one, the documents of the project with their linkable items, what a table names outside itself, and the item of
   this table. */
export interface Reach {
  related: (property: Property) => Doc | null | undefined;
  tableOf: (item: string) => Doc | null | undefined;
  readonly linked: Linked;
  named: (item: string) => Named;
  itemName: (item: string) => string | undefined;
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
  if (!rollup.via) {
    return [];
  }
  if (rollup.via === LINKED_ROWS) {
    return linkedWith(row, reach);
  }
  if (rollup.via === ITSELF) {
    return [{ doc, item: reach.own, row }];
  }
  const via = doc.properties.find(one => one.id === rollup.via);
  if (!via) {
    return [];
  }
  const keys = valueOf(row, via);
  const named = typeof keys === 'object' ? keys : [];
  if (via.type !== 'relation') {
    return [];
  }
  /* items of the project, by their names */
  if (via.target === PROJECT) {
    return named.map(id => ({ name: reach.itemName(id) ?? id }));
  }
  /* rows of a knowledge table, this one where none is named */
  const other = reach.related(via);
  const item = via.target ?? reach.own;
  if (other) {
    return named.flatMap(id => {
      const found = rowNamed(other, id);
      return found ? [{ doc: other, item, row: found }] : [];
    });
  }
  /* items of another document, by their names */
  return named.map(id => ({ name: itemNamed(reach.linked, via.target, id)?.name ?? id }));
}

/* the rows and items of other documents a row is linked with: those that have its id, which only a row that Link gave
   an id has (linkedId) */
function linkedWith(row: Row, reach: Reach): Fetched[] {
  if (!linkedId(row.id)) {
    return [];
  }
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
      ? doc.properties.find(one => one.name.toLowerCase() === present(rollup.shows, 'rollup.shows').toLowerCase())
      : doc.properties.find(one => one.id === rollup.shows);

/* the property a rollup reads what it shows as, for what is shown of it and the calculations that suit it: the first
   of the rows it fetched that has it */
const readAs = (rollup: Property, all: readonly Fetched[]): Property | undefined => {
  for (const one of all) {
    const property = 'doc' in one ? shownIn(rollup, one.doc) : undefined;
    if (property) {
      return property;
    }
  }
  return undefined;
};

/* The texts a rollup shows for a row: each value of what it fetched, as it reads (an option by its name, a row by its
   title), or one text that is the calculation of them. */
export function rolledUp(
  doc: Doc,
  rollup: Property,
  row: Row,
  reach: Reach,
  busy: ReadonlySet<string> = new Set([rollup.id]),
): string[] {
  const all = upward(doc, rollup, reach) ? [{ doc, item: reach.own, row }] : fetched(doc, rollup, row, reach);
  const as = readAs(rollup, all);
  if (rollup.calculate) {
    /* the values as rows of one property, of the type of what is shown, or the names as texts */
    const property: Property = as ?? { id: 'shown', name: rollup.name, type: 'text' };
    const rows = all.map((one, at): Row => ({ id: `${at}`, cells: cellOf(doc, rollup, one, property, reach, busy) }));
    const result = calculated({ ...property, id: property.id }, rows, rollup.calculate);
    return result === undefined ? [] : [result];
  }
  return all.flatMap(one => {
    if (!('doc' in one)) {
      return rollup.shows === undefined ? [one.name] : [];
    }
    if (rollup.shows === undefined) {
      return [titleOf(one.doc, one.row)];
    }
    if (rollup.shows === HIERARCHICAL_NAME) {
      return [namedUp(doc, rollup, one, reach, busy)];
    }
    const property = shownIn(rollup, one.doc);
    return property ? saidOf(one.doc, property, valueOf(one.row, property), reach.named(one.item)) : [];
  });
}

/* Whether a rollup shows the hierarchical name of the row itself: through the relation its table says which row a row
   is under by (upwardOf), the path of the row above is the row's own path without its own name, so the row's own path
   is shown, its own name last (Peter, 2026-12-17). */
function upward(doc: Doc, rollup: Property, reach: Reach): boolean {
  if (rollup.shows !== HIERARCHICAL_NAME) {
    return false;
  }
  const via = doc.properties.find(one => one.id === rollup.via);
  return !!via && via.type === 'relation' && upwardOf(doc, reach.own, via) === via;
}
/* The hierarchical name of a row a rollup fetched: up the relation it fetched through where that is one of the row's
   own table, and named by the property the rollup says (TableProperty.nameFrom). */
const namedUp = (
  doc: Doc,
  rollup: Property,
  one: { doc: Doc; item: string; row: Row },
  reach: Reach,
  busy: ReadonlySet<string>,
): string =>
  hierarchicalName(one.doc, one.row, reach, {
    item: one.item,
    up: one.doc === doc ? doc.properties.find(found => found.id === rollup.via) : undefined,
    by: rollup.nameFrom,
    busy,
  });
/* what a fetched row or item holds of the property a rollup calculates with, as a cell of it */
function cellOf(
  doc: Doc,
  rollup: Property,
  one: Fetched,
  as: Property,
  reach: Reach,
  busy: ReadonlySet<string>,
): Array<DeepReadonly<TableCell>> {
  if (!('doc' in one)) {
    return rollup.shows === undefined ? [{ property: as.id, text: one.name }] : [];
  }
  if (rollup.shows === undefined) {
    return [{ property: as.id, text: titleOf(one.doc, one.row) }];
  }
  if (rollup.shows === HIERARCHICAL_NAME) {
    return [{ property: as.id, text: namedUp(doc, rollup, one, reach, busy) }];
  }
  const property = shownIn(rollup, one.doc);
  const cell = property && property.type === as.type && one.row.cells?.find(found => found.property === property.id);
  return cell ? [{ ...cell, property: as.id }] : [];
}

/* the calculations a rollup can make of what it shows, by the type of what it shows */
export const rollupCalculations = (doc: Doc, rollup: Property, reach: Reach): ReturnType<typeof calculationsOfValues> =>
  calculationsOfValues(showsType(doc, rollup, reach) ?? 'text');

/* the type of what a rollup shows, where it shows a property of the one table it fetches from */
function showsType(doc: Doc, rollup: Property, reach: Reach): TableProperty['type'] | undefined {
  if (rollup.shows === undefined || rollup.shows === HIERARCHICAL_NAME || rollup.via === LINKED_ROWS) {
    return undefined;
  }
  const table = sourceTable(doc, rollup, reach);
  return table?.properties.find(one => one.id === rollup.shows)?.type;
}

/* the one knowledge table a rollup fetches rows of: the one a relation names rows of, or this table for the row
   itself; none for a relation to items of the project or another document, and for linked rows */
export function sourceTable(doc: Doc, rollup: Pick<Property, 'via'>, reach: Reach): Doc | null | undefined {
  if (rollup.via === ITSELF) {
    return doc;
  }
  const via = doc.properties.find(one => one.id === rollup.via);
  return via?.type === 'relation' ? reach.related(via) : undefined;
}

/* What a rollup can fetch from, each with what it is called: the relations of the table, and the rows
   it is linked with, and the row itself. */
export const rollupSources = (doc: Doc): ReadonlyArray<readonly [string, string]> => [
  ...doc.properties.filter(one => one.type === 'relation').map(one => [one.id, one.name] as const),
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
): ReadonlyArray<readonly [string, string]> | null {
  if (rollup.via === LINKED_ROWS) {
    return null;
  }
  const table = sourceTable(doc, rollup, reach);
  return [
    ['', 'The name of each'],
    [HIERARCHICAL_NAME, 'Hierarchical Name'],
    ...(table?.properties.filter(one => !one.title && one.type !== 'rollup').map(one => [one.id, one.name] as const) ??
      []),
  ];
}

/* The relation a row of a table is under another row of it by, among those of the table to itself: the one that
   nests the rows ("Nest rows by this"); where none does, the one given (a rollup through it); else the one that holds
   one row, or the first. */
function upwardOf(doc: Doc, own: string, given?: Property): Property | undefined {
  const itself = doc.properties.filter(one => one.type === 'relation' && (!one.target || one.target === own));
  return (
    itself.find(one => one.parent) ??
    (given && itself.includes(given) ? given : undefined) ??
    itself.find(one => one.limit === 'one') ??
    itself[0]
  );
}
/* what names a row in its hierarchical name: the property the rollup says (any property, a relation and a rollup
   too, as it reads), or its title; its title where that says nothing. busy holds the rollups being worked out, so
   that one that names by itself, round about or not, gives the title in place of going on forever. */
function nameOf(
  doc: Doc,
  item: string,
  row: Row,
  by: string | undefined,
  reach: Reach,
  busy: ReadonlySet<string>,
): string {
  const property = by === undefined ? undefined : doc.properties.find(one => one.id === by);
  if (!property || property.title) {
    return titleOf(doc, row);
  }
  const said =
    property.type === 'rollup'
      ? busy.has(property.id)
        ? []
        : item === reach.own
          ? rolledUp(doc, property, row, reach, new Set([...busy, property.id]))
          : []
      : saidOf(doc, property, valueOf(row, property), reach.named(item));
  const text = said.join(', ');
  return text || titleOf(doc, row);
}

/* What a hierarchical name can name each row by: its title, or any other property of the table it fetches rows of,
   a relation and a rollup too. */
export function rollupNames(
  doc: Doc,
  rollup: Pick<Property, 'via'>,
  reach: Reach,
): ReadonlyArray<readonly [string, string]> {
  const table = sourceTable(doc, rollup, reach);
  return [
    ['', 'Title'],
    ...(table?.properties.filter(one => !one.title).map(one => [one.id, one.name] as const) ?? []),
  ];
}

/** The hierarchical name of a row: the names of the rows it is under, from the top, and its own, between " / ", as
    "Europe / Germany / Berlin". A row is under the row the relation of its table names that says so (upwardOf), and
    each is named by the property `by` names, or by its title. A row that is under itself, by a loop of parents, stops
    where the loop begins. */
export function hierarchicalName(
  doc: Doc,
  row: Row,
  reach?: Reach,
  {
    item,
    up,
    by,
    busy,
  }: { item?: string; up?: Property | undefined; by?: string | undefined; busy?: ReadonlySet<string> } = {},
): string {
  const own = item ?? reach?.own ?? '';
  const parent = upwardOf(doc, own, up);
  const name = (one: Row): string => (reach ? nameOf(doc, own, one, by, reach, busy ?? new Set()) : titleOf(doc, one));
  const names = [name(row)];
  const seen = new Set([row.id]);
  for (let at: Row = row; parent;) {
    const above = valueOf(at, parent);
    const id = typeof above === 'object' ? above[0] : undefined;
    const next = id === undefined ? undefined : rowNamed(doc, id);
    if (!next || seen.has(next.id)) {
      break;
    }
    at = next;
    seen.add(at.id);
    names.unshift(name(at));
  }
  return names.join(' / ');
}
