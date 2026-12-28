/* A knowledge table as a shared document (spec 102, applied to the knowledge designer): the table itself (which view it
   was left in), each property, each view and each row an object of its own, so that a change is the objects it adds,
   changes or takes away, and two participants that change two rows at once change two objects. The members of a
   property and of a view are members of its object, and each cell of a row is a member of the row's object (`c.` and
   the id of its property), so that two people who change two cells of one row both keep their change: a change of an
   object carries what it was before (`was`), and the host sets of it only the members that change changed. The
   properties, views and rows keep their order by a number each (order.ts). Nothing here draws. */
import type { KnowledgeTableDocument, TableCell, TableProperty, TableView } from '../../document';
import { CALCULATIONS, COLOURS, OPERATORS, TYPES, VALUES } from '../../document';

import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { textOrder } from '../../../../../../core/platform/texts/order';
import { drop } from '../../../../../../core/platform/drop';
import { knownAs } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

/* the members of an object besides its id, its type and its order: what it holds */
type Members = Record<string, unknown>;
interface Base {
  id: string;
  /* what the object was before a change, as a change travels; never held */
  was?: TableObject;
}
export type TableObject =
  (Base & { t: 't'; activeView?: string }) | (Base & { t: 'p' | 'v' | 'r'; order: number } & Members);
export type TableShared = Shared<TableObject>;

/* the id of the object that is the table itself, and the ids of the objects of a property, a view and a row */
export const TABLE_ID = 'table';
const PREFIX = { p: 'p.', v: 'v.', r: 'r.' } as const;
/* how long an id of a property, a view or a row may be, so that the id of its object is one of the protocol */
const OWN_ID_LENGTH = 62;
/* the member of a row's object that holds the cell of a property */
const CELL = 'c.';
const MOST_TEXT = 100_000;
const FILTER_DEPTH = 3;
const MIN_WIDTH = 32;

/* ---- what a member may hold ----------------------------------------------------------------------------------- */

const isRecord = (value: unknown): value is Members =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= OWN_ID_LENGTH;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const only = (value: Members, keys: readonly string[]): boolean => Object.keys(value).every(key => keys.includes(key));
const listOf = (value: unknown, each: (one: unknown) => boolean): boolean =>
  Array.isArray(value) && value.length <= 10_000 && value.every(each);
const among =
  (values: readonly string[]) =>
  (value: unknown): boolean =>
    typeof value === 'string' && values.includes(value);

/* the value of a cell, or of a condition: the one key it holds it under, among those of `keys` beside */
function holdsValue(value: Members, beside: readonly string[], needed: boolean): boolean {
  if (!only(value, [...beside, ...VALUES])) {
    return false;
  }
  const held = VALUES.filter(key => value[key] !== undefined);
  if (held.length > 1 || (needed && !held.length)) {
    return false;
  }
  const [key] = held;
  const one = key && value[key];
  switch (key) {
    case undefined:
      return true;
    case 'number':
      return isNumber(one);
    case 'checked':
      return one === true;
    case 'options':
      return listOf(one, option => isRecord(option) && only(option, ['option']) && isText(option.option));
    case 'rows':
      return listOf(one, row => isRecord(row) && only(row, ['row']) && isText(row.row));
    case 'items':
      return listOf(one, item => isRecord(item) && only(item, ['item']) && isText(item.item));
    default:
      return isText(one);
  }
}
const isOption = (value: unknown): boolean =>
  isRecord(value) &&
  only(value, ['id', 'name', 'colour']) &&
  isText(value.id) &&
  isText(value.name) &&
  (value.colour === undefined || among(COLOURS)(value.colour));
const isColumn = (value: unknown): boolean =>
  isRecord(value) &&
  only(value, ['property', 'visible', 'width', 'wrap', 'calculate']) &&
  isText(value.property) &&
  (value.visible === undefined || value.visible === false) &&
  (value.width === undefined || (Number.isInteger(value.width) && (value.width as number) >= MIN_WIDTH)) &&
  (value.wrap === undefined || value.wrap === true) &&
  (value.calculate === undefined || among(CALCULATIONS)(value.calculate));
const isSort = (value: unknown): boolean =>
  isRecord(value) &&
  only(value, ['property', 'direction']) &&
  isText(value.property) &&
  (value.direction === undefined || value.direction === 'descending');
function isFilter(value: unknown, level: number): boolean {
  if (!isRecord(value)) {
    return false;
  }
  if ('conditions' in value || 'match' in value) {
    return (
      level < FILTER_DEPTH &&
      only(value, ['match', 'conditions']) &&
      among(['all', 'any'])(value.match) &&
      listOf(value.conditions, one => isFilter(one, level + 1))
    );
  }
  return (
    isText(value.property) && among(OPERATORS)(value.operator) && holdsValue(value, ['property', 'operator'], false)
  );
}

/* what each kind of object may hold beside its id, its type, its order and what it was */
const PROPERTY = [
  'name',
  'type',
  'title',
  'options',
  'target',
  'limit',
  'parent',
  'backlinkName',
  'via',
  'shows',
  'nameFrom',
  'calculate',
];
const VIEW = [
  'name',
  'columns',
  'sorts',
  'filterMatch',
  'filter',
  'groupBy',
  'hideEmptyGroups',
  'freeze',
  'groupOrder',
  'hiddenGroups',
  'collapsed',
];
const isProperty = (value: Members): boolean =>
  only(value, PROPERTY) &&
  isText(value.name) &&
  among(TYPES)(value.type) &&
  (value.title === undefined || value.title === true) &&
  (value.options === undefined || listOf(value.options, isOption)) &&
  (value.target === undefined || isText(value.target)) &&
  (value.limit === undefined || value.limit === 'one' || value.limit === 'any') &&
  (value.parent === undefined || value.parent === true) &&
  (value.backlinkName === undefined || isText(value.backlinkName)) &&
  (value.via === undefined || isText(value.via)) &&
  (value.shows === undefined || isText(value.shows)) &&
  (value.calculate === undefined || among(CALCULATIONS)(value.calculate));
const isView = (value: Members): boolean =>
  only(value, VIEW) &&
  isText(value.name) &&
  (value.columns === undefined || listOf(value.columns, isColumn)) &&
  (value.sorts === undefined || listOf(value.sorts, isSort)) &&
  (value.filterMatch === undefined || value.filterMatch === 'any') &&
  (value.filter === undefined || listOf(value.filter, one => isFilter(one, 1))) &&
  (value.groupBy === undefined || isText(value.groupBy)) &&
  (value.hideEmptyGroups === undefined || value.hideEmptyGroups === true) &&
  (value.freeze === undefined || isText(value.freeze)) &&
  ['groupOrder', 'hiddenGroups', 'collapsed'].every(key => value[key] === undefined || listOf(value[key], isText));
const isRow = (value: Members): boolean =>
  Object.entries(value).every(
    ([key, cell]) =>
      key.startsWith(CELL) && isId(key.slice(CELL.length)) && isRecord(cell) && holdsValue(cell, [], true),
  );

/* ---- an object as one line, and back ---------------------------------------------------------------------------- */

/* the members of an object in one order, so that the same object is the same line */
const sorted = (value: Members): Members =>
  Object.fromEntries(
    Object.keys(value)
      .filter(key => value[key] !== undefined)
      .sort(textOrder)
      .map(key => [key, value[key]]),
  );
function plain(object: TableObject): Members {
  const { id, t, was: _was, ...rest } = object as Base & Members;
  const { order, ...members } = rest;
  return { id, t, ...(order !== undefined ? { order } : {}), ...sorted(members) };
}
/* The line a knowledge table's object is shared as, with what it was where that is kept. */
export function lineOfTable(object: TableObject): string {
  return JSON.stringify({ ...plain(object), ...(object.was ? { was: plain(object.was) } : {}) });
}

/* the object a parsed line holds, where it is one a knowledge table can hold; was says whether it may carry what it
   was */
function objectOfValue(value: unknown, was: boolean): TableObject | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { id, t, order, was: before, ...members } = value;
  if (typeof id !== 'string' || id.length > 64) {
    return undefined;
  }
  let earlier: TableObject | undefined;
  if (before !== undefined) {
    if (!was) {
      return undefined;
    }
    earlier = objectOfValue(before, false);
    if (!earlier || earlier.id !== id || earlier.t !== t) {
      return undefined;
    }
  }
  const withWas = <O extends TableObject>(object: O): O => (earlier ? { ...object, was: earlier } : object);
  if (t === 't') {
    if (id !== TABLE_ID || order !== undefined || !only(members, ['activeView'])) {
      return undefined;
    }
    if (members.activeView !== undefined && !isText(members.activeView)) {
      return undefined;
    }
    return withWas({
      id,
      t,
      ...(members.activeView !== undefined ? { activeView: members.activeView } : {}),
    });
  }
  if (t !== 'p' && t !== 'v' && t !== 'r') {
    return undefined;
  }
  if (!id.startsWith(PREFIX[t]) || !isId(id.slice(2)) || !isNumber(order)) {
    return undefined;
  }
  const fits = t === 'p' ? isProperty(members) : t === 'v' ? isView(members) : isRow(members);
  return fits ? withWas({ id, t, order, ...members }) : undefined;
}
/* The object of a knowledge table a shared line holds, or nothing where it holds none. */
export function tableOfLine(line: string): TableObject | undefined {
  try {
    return objectOfValue(JSON.parse(line), true);
  } catch {
    return undefined;
  }
}

/* the objects in one order: the table first, then the properties, the views and the rows, each by its order */
const RANK = { t: 0, p: 1, v: 2, r: 3 } as const;
function settledTable(document: TableShared): TableShared {
  const seen = new Set<string>();
  const objects = [...document.objects]
    .sort(
      (a, b) =>
        RANK[a.t] - RANK[b.t] ||
        ((a as { order?: number }).order ?? 0) - ((b as { order?: number }).order ?? 0) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .filter(object => !seen.has(object.id) && !!seen.add(object.id))
    .map(({ was: _was, ...object }) => object as TableObject);
  return { ...document, objects };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
export const TABLE_LINES: Lines<TableObject> = {
  lineOf: lineOfTable,
  objectOf: tableOfLine,
  settled: settledTable,
  /* a change of an object carries what it was changed from */
  sent: (object, before) => (before ? { ...object, was: before } : object),
  /* An object the host holds, with the members the change changed set as the change has them, and every other member
     as the host holds it: two people that change two cells of a row, or the name and the place of a property, both
     keep their change. */
  merged: (held, incoming) => {
    const { was, ...object } = incoming;
    if (!was || held === incoming) {
      return object;
    }
    const next: Members = { ...held };
    delete next.was;
    const before = was as Members;
    const after = object as Members;
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (key === 'id' || key === 't' || same(before[key], after[key])) {
        continue;
      }
      if (after[key] === undefined) {
        drop(next, key);
      } else {
        next[key] = after[key];
      }
    }
    return next as TableObject;
  },
};

/* ---- the document, from the objects and back ---------------------------------------------------------------- */

/* a row's cells as members of its object, and back */
function cellsOf(row: Members): TableCell[] {
  return Object.keys(row)
    .filter(key => key.startsWith(CELL))
    .sort(textOrder)
    .map(key => ({ property: key.slice(CELL.length), ...(row[key] as Omit<TableCell, 'property'>) }));
}

/* the document of a knowledge table, made of its objects */
export function tableDocOf(shared: TableShared): KnowledgeTableDocument {
  const { objects } = settledTable(shared);
  const table = objects.find(object => object.t === 't') as { activeView?: string } | undefined;
  const members = (object: TableObject): Members => {
    const { id: _id, t: _t, order: _order, was: _was, ...rest } = object as Base & Members;
    return rest;
  };
  const own = (object: TableObject): string => object.id.slice(2);
  const doc: KnowledgeTableDocument = {
    properties: objects
      .filter(object => object.t === 'p')
      .map(object => knownAs<TableProperty>({ id: own(object), ...members(object) })),
    views: objects
      .filter(object => object.t === 'v')
      .map(object => knownAs<TableView>({ id: own(object), ...members(object) })),
    rows: objects
      .filter(object => object.t === 'r')
      .map(object => {
        const cells = cellsOf(members(object));
        return { id: own(object), ...(cells.length ? { cells } : {}) };
      }),
  };
  return table?.activeView !== undefined ? { activeView: table.activeView, ...doc } : doc;
}

/* The objects of a document a person changed: each property, view and row keeps the order of its object before, where
   the order it now stands in allows. A property, a view or a row whose id another of its kind has already is left out,
   as the table could not tell them apart (a file holds no such two: it is not read). The numbers are collaborate's
   (ordersOf, what it hands the tool's form). */
export function tableSharedOf(
  ordersOf: SharingKit['ordersOf'],
  doc: KnowledgeTableDocument,
  before?: TableShared,
): TableShared {
  const was = new Map(
    (before?.objects ?? []).flatMap(object => ('order' in object ? [[object.id, object.order]] : [])),
  );
  const objects: TableObject[] = [
    { id: TABLE_ID, t: 't', ...(doc.activeView !== undefined ? { activeView: doc.activeView } : {}) },
  ];
  const add = <E extends { id: string }>(
    t: 'p' | 'v' | 'r',
    list: readonly E[],
    members: (one: E) => Members,
  ): void => {
    const seen = new Set<string>();
    const kept = list.filter(one => isId(one.id) && !seen.has(one.id) && !!seen.add(one.id));
    const ids = kept.map(one => PREFIX[t] + one.id);
    const orders = ordersOf(ids, was);
    kept.forEach((one, at) => objects.push({ id: nth(ids, at), t, order: nth(orders, at), ...members(one) }));
  };
  const strip = (one: { id: string }): Members => {
    const { id: _id, ...rest } = one as Members;
    return sorted(rest);
  };
  add('p', doc.properties, strip as (one: TableProperty) => Members);
  add('v', doc.views, strip as (one: TableView) => Members);
  add('r', doc.rows, row =>
    Object.fromEntries(
      (row.cells ?? []).map(({ property, ...value }) => [CELL + property, sorted(value as Members)] as const),
    ),
  );
  return { objects };
}
