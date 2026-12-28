import type {
  KnowledgeTableDocument,
  TableCalculation,
  TableCell,
  TableCellKey,
  TableCondition,
  TableFilter,
  TableOperator,
  TableProperty,
  TablePropertyKind,
  TableRow,
  TableView,
} from '../document';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import { isShortGuid } from '../../../../../core/platform/ids';
import { PROJECT } from '../document';
import { nonEmpty, nth } from '../../../../../core/platform/present';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;
type View = DeepReadonly<TableView>;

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
const isEmpty = (value: DeepReadonly<TableValue> | undefined): boolean =>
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

/* ---- the columns ---- */

/* the properties a view shows, in its order: the columns it lists first, the others after them as the table has
   them, without the ones it hides; the property that names a row is always there */
export function columnsIn(doc: Doc, view: View | undefined): Property[] {
  const listed = (view?.columns ?? []).map(column => column.property);
  const hidden = new Set(
    (view?.columns ?? []).filter(column => column.visible === false).map(column => column.property),
  );
  return [
    ...listed.flatMap(id => doc.properties.find(property => property.id === id) ?? []),
    ...doc.properties.filter(property => !listed.includes(property.id)),
  ].filter(property => property.title || !hidden.has(property.id));
}

/* ---- the filter ---- */

const TEXTS: readonly TableOperator[] = ['is', 'is-not', 'contains', 'does-not-contain', 'starts-with', 'ends-with'];
const NUMBERS: readonly TableOperator[] = [
  'equals',
  'does-not-equal',
  'greater-than',
  'less-than',
  'at-least',
  'at-most',
];
const MOMENTS: readonly TableOperator[] = ['is', 'is-before', 'is-after', 'is-on-or-before', 'is-on-or-after'];
const SEVERAL: readonly TableOperator[] = ['contains', 'does-not-contain'];
/* the comparisons of each type, in the order of the definition: the first is the one a new condition starts with */
const COMPARISONS: Record<TablePropertyKind, readonly TableOperator[]> = {
  text: TEXTS,
  number: NUMBERS,
  checkbox: ['is-checked', 'is-not-checked'],
  date: MOMENTS,
  dateTime: MOMENTS,
  time: MOMENTS,
  selection: ['is', 'is-not'],
  multipleSelection: SEVERAL,
  relation: SEVERAL,
  /* what a rollup shows is fetched as the table shows, and no view filters by it */
  rollup: [],
};
/* the comparisons a condition on a property of a type chooses from: every type is also empty or not */
export const comparisonsOf = (type: TablePropertyKind): readonly TableOperator[] => [
  ...COMPARISONS[type],
  'is-empty',
  'is-not-empty',
];
/* true where a comparison compares with nothing, so that its condition holds no value */
export const comparesNothing = (operator: TableOperator): boolean =>
  operator === 'is-empty' || operator === 'is-not-empty' || operator === 'is-checked' || operator === 'is-not-checked';

/* A moment of any of the three kinds as a number, so that two compare: a date and a time of day as they are written,
   a date and time by its instant, whatever offset it is written with. */
const moment = (written: string): number => {
  const time = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(written);
  return time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3] ?? 0) : Date.parse(written);
};
/* Whether a row holds what a condition asks of its property, by the comparison the condition stores. A comparison
   that says something differs holds for a row that has nothing to compare; every other one does not. */
function holds(row: Row, property: Property, condition: DeepReadonly<TableCondition>): boolean {
  const { operator } = condition;
  const value = valueOf(row, property);
  const empty = isEmpty(value);
  if (operator === 'is-empty') {
    return empty;
  }
  if (operator === 'is-not-empty') {
    return !empty;
  }
  const other = held(condition, property.type);
  const negative = operator === 'is-not' || operator.startsWith('does-not') || operator === 'is-not-checked';
  switch (property.type) {
    case 'checkbox':
      return !!value === (operator === 'is-checked');
    case 'selection': {
      const same = other !== undefined && value === other;
      return operator === 'is' ? same : !same;
    }
    case 'multipleSelection':
    case 'relation': {
      const wanted = listOf(other)[0];
      const has = wanted !== undefined && listOf(value).includes(wanted);
      return operator === 'contains' ? has : !has;
    }
    case 'number':
      if (typeof value !== 'number' || typeof other !== 'number') {
        return negative;
      }
      switch (operator) {
        case 'equals':
          return value === other;
        case 'does-not-equal':
          return value !== other;
        case 'greater-than':
          return value > other;
        case 'less-than':
          return value < other;
        case 'at-least':
          return value >= other;
        case 'at-most':
          return value <= other;
        default:
          return false;
      }
    case 'date':
    case 'dateTime':
    case 'time': {
      if (empty || !textOf(other)) {
        return false;
      }
      const [at, wanted] = [moment(textOf(value)), moment(textOf(other))];
      switch (operator) {
        case 'is':
          return at === wanted;
        case 'is-before':
          return at < wanted;
        case 'is-after':
          return at > wanted;
        case 'is-on-or-before':
          return at <= wanted;
        case 'is-on-or-after':
          return at >= wanted;
        default:
          return false;
      }
    }
    default: {
      /* a text, ignoring case, as a sort does */
      const [text, wanted] = [textOf(value).toLowerCase(), textOf(other).toLowerCase()];
      const found =
        operator === 'is' || operator === 'is-not'
          ? text === wanted
          : operator === 'contains' || operator === 'does-not-contain'
            ? text.includes(wanted)
            : operator === 'starts-with'
              ? text.startsWith(wanted)
              : operator === 'ends-with' && text.endsWith(wanted);
      return negative ? !found : found;
    }
  }
}
/* Whether a row passes a list of conditions and groups, of which all have to hold or any one is enough. A list that
   asks nothing keeps every row. */
function kept(doc: Doc, list: DeepReadonly<TableFilter[]>, match: 'all' | 'any', row: Row): boolean {
  const results = list.flatMap(one => {
    if ('conditions' in one) {
      return [kept(doc, one.conditions, one.match, row)];
    }
    const property = doc.properties.find(other => other.id === one.property);
    return property ? [holds(row, property, one)] : [];
  });
  return !results.length || (match === 'any' ? results.some(Boolean) : results.every(Boolean));
}

/* ---- the sorts ---- */

/* How the values two rows have for a property compare, by the sort of its type: a text ignoring case, numbers as
   numbers, unchecked first, moments in time, options in their order (by the first where a row has several), a
   relation by the title of the first related row, and a link by the name of its item. */
function compared(doc: Doc, a: Row, b: Row, property: Property, named: Named): number {
  const [left, right] = [valueOf(a, property), valueOf(b, property)];
  switch (property.type) {
    case 'number':
      return Number(left) - Number(right);
    case 'checkbox':
      return Number(!!left) - Number(!!right);
    case 'date':
    case 'dateTime':
    case 'time':
      return moment(textOf(left)) - moment(textOf(right)) || 0;
    case 'selection':
    case 'multipleSelection': {
      const place = (value: TableValue | undefined): number =>
        (property.options ?? []).findIndex(option => option.id === listOf(value)[0]);
      return place(left) - place(right);
    }
    default: {
      const said = (value: TableValue | undefined): string =>
        (saidOf(doc, property, value, named)[0] ?? '').toLowerCase();
      const [first, second] = [said(left), said(right)];
      return first < second ? -1 : first > second ? 1 : 0;
    }
  }
}

/* The rows a view shows, in its order: those that pass its filter and hold what is searched for, by its sorts, the
   first first. A row without a value for a sort is last in both directions; a checkbox without a tick is unchecked.
   Rows the sorts do not tell apart stay in the order of the table. */
export function rowsIn(doc: Doc, view: View | undefined, search = '', named: Named = UNNAMED): Row[] {
  const find = search.trim().toLowerCase();
  const rows = doc.rows.filter(
    row =>
      kept(doc, view?.filter ?? [], view?.filterMatch ?? 'all', row) &&
      (!find ||
        doc.properties.some(property =>
          saidOf(doc, property, valueOf(row, property), named).some(said => said.toLowerCase().includes(find)),
        )),
  );
  const sorts = (view?.sorts ?? []).flatMap(sort => {
    const property = doc.properties.find(one => one.id === sort.property);
    return property ? [{ property, descending: sort.direction === 'descending' }] : [];
  });
  if (!sorts.length) {
    return rows;
  }
  return [...rows].sort((a, b) => {
    for (const { property, descending } of sorts) {
      const [none, other] =
        property.type === 'checkbox' ? [false, false] : [isEmpty(valueOf(a, property)), isEmpty(valueOf(b, property))];
      const order =
        none || other ? Number(none) - Number(other) : compared(doc, a, b, property, named) * (descending ? -1 : 1);
      if (order) {
        return order;
      }
    }
    return 0;
  });
}

/* ---- the groups ---- */

/* the key of the group of the rows without a value */
export const NO_VALUE = 'none';
/* A group of a grouped view: its key (the option's id, the related row's id, true or false, or none), what it is
   called, whether it is an option, which is drawn as a tag in its colour, its rows in the order of the view, and
   whether the view hides it, folds it, and shows it: a hidden one does not show, and neither does one without rows
   where the view hides those. */
export interface TableGroup {
  key: string;
  label: string;
  tag: boolean;
  colour: string | undefined;
  rows: Row[];
  hidden: boolean;
  folded: boolean;
  shows: boolean;
}
/* the properties a view is grouped by */
export const groupable = (property: Pick<Property, 'type'>): boolean =>
  property.type === 'selection' ||
  property.type === 'multipleSelection' ||
  property.type === 'checkbox' ||
  property.type === 'relation';
/* The groups of a view, of rows that are in its order already: every group of the grouping, in the order shown, which
   is the keys the view lists and the others after them in their natural order. That is the options in theirs, the
   related rows as the rows first name them, checked before unchecked, and the rows without a value last. A row with
   several values is under each. Nothing where the view is not grouped. */
export function groupsIn(
  doc: Doc,
  view: View | undefined,
  rows: readonly Row[],
  named: Named = UNNAMED,
): TableGroup[] | undefined {
  const by = doc.properties.find(property => property.id === view?.groupBy);
  /* a view grouped by the parent relation has no groups: it nests its rows (nestedIn) */
  if (!view || !by || !groupable(by) || nests(by)) {
    return undefined;
  }
  const groups = new Map<string, Pick<TableGroup, 'label' | 'tag' | 'colour'>>();
  const plain = (label: string): Pick<TableGroup, 'label' | 'tag' | 'colour'> => ({
    label,
    tag: false,
    colour: undefined,
  });
  if (by.type === 'checkbox') {
    groups.set('true', plain('Checked')).set('false', plain('Unchecked'));
  } else if (by.type === 'relation') {
    for (const row of rows) {
      for (const id of listOf(valueOf(row, by))) {
        const title = groups.has(id) ? undefined : relatedName(doc, by, id, named);
        if (title !== undefined) {
          groups.set(id, plain(title));
        }
      }
    }
  } else {
    for (const option of by.options ?? []) {
      groups.set(option.id, { label: option.name, tag: true, colour: option.colour });
    }
  }
  if (by.type !== 'checkbox') {
    groups.set(NO_VALUE, plain(''));
  }
  /* a value that names an option or a row that is gone is no value */
  const keysOf = (row: Row): readonly string[] => {
    if (by.type === 'checkbox') {
      return [String(!!valueOf(row, by))];
    }
    const keys = listOf(valueOf(row, by)).filter(key => groups.has(key));
    return keys.length ? keys : [NO_VALUE];
  };
  const under = new Map<string, Row[]>();
  for (const row of rows) {
    for (const key of new Set(keysOf(row))) {
      under.set(key, [...(under.get(key) ?? []), row]);
    }
  }
  const listed = [...new Set(view.groupOrder ?? [])].filter(key => groups.has(key));
  return [...listed, ...[...groups.keys()].filter(key => !listed.includes(key))].map(key => {
    const of = under.get(key) ?? [];
    const hidden = !!view.hiddenGroups?.includes(key);
    return {
      key,
      ...plain(''),
      ...groups.get(key),
      rows: of,
      hidden,
      folded: !!view.collapsed?.includes(key),
      shows: !hidden && !(view.hideEmptyGroups && !of.length),
    };
  });
}

/* ---- the rows under their parents (FR-024) ---- */

/* the relation that says which row a row is under */
const nests = (property: Pick<Property, 'type' | 'parent'>): boolean =>
  property.type === 'relation' && !!property.parent;
/* A row of a view that nests: how deep it is under the rows at the top, the row it shows under, whether rows are
   under it, and whether it is folded, so that they do not show. */
export interface NestedRow {
  row: Row;
  depth: number;
  under?: string | undefined;
  parent: boolean;
  folded: boolean;
}
/* The rows of a view grouped by the parent relation, of rows that are in its order already: each under its parent,
   to any depth, in that order. The parent of a row is the first row its cell names. A row whose parent is not among
   the rows that show, as one the filter leaves out or one that is gone, is at the top, and so is a row of a circle
   that a file holds, so that every row shows once. folded is the rows whose rows do not show: what the view keeps
   (`collapsed`), or what a window keeps for a table that cannot be changed. Nothing where the view does not nest. */
export function nestedIn(
  doc: Doc,
  view: View | undefined,
  rows: readonly Row[],
  folded: readonly string[] = view?.collapsed ?? [],
): NestedRow[] | undefined {
  const by = doc.properties.find(property => property.id === view?.groupBy);
  if (!view || !by || !nests(by)) {
    return undefined;
  }
  const shown = new Map(rows.map(row => [row.id, row]));
  const parentOf = (row: Row): string | undefined => {
    const parent = listOf(valueOf(row, by))[0];
    return parent !== undefined && parent !== row.id && shown.has(parent) ? parent : undefined;
  };
  const under = new Map<string, Row[]>();
  for (const row of rows) {
    const parent = parentOf(row);
    if (parent !== undefined) {
      under.set(parent, [...(under.get(parent) ?? []), row]);
    }
  }
  const nested: NestedRow[] = [];
  const placed = new Set<string>();
  const place = (row: Row, depth: number, above?: string): void => {
    if (placed.has(row.id)) {
      return;
    }
    placed.add(row.id);
    const below = under.get(row.id) ?? [];
    const closed = below.length > 0 && folded.includes(row.id);
    nested.push({ row, depth, under: above, parent: below.length > 0, folded: closed });
    /* the rows under a folded one do not show, and are not shown anywhere else */
    for (const one of below) {
      if (closed) {
        hide(one);
      } else {
        place(one, depth + 1, row.id);
      }
    }
  };
  const hide = (row: Row): void => {
    if (placed.has(row.id)) {
      return;
    }
    placed.add(row.id);
    for (const one of under.get(row.id) ?? []) {
      hide(one);
    }
  };
  for (const row of rows) {
    if (parentOf(row) === undefined) {
      place(row, 0);
    }
  }
  /* what is left is under each other in a circle: each of them is at the top, with the others under it as far as
     they are not placed yet */
  for (const row of rows) {
    place(row, 0);
  }
  return nested;
}

/* ---- the calculations ---- */

const COUNTS: readonly TableCalculation[] = [
  'count-all',
  'count-values',
  'count-unique',
  'count-empty',
  'count-not-empty',
  'percent-empty',
  'percent-not-empty',
];
const OF_DATES: readonly TableCalculation[] = ['earliest', 'latest', 'date-range'];
const OF_NUMBERS: readonly TableCalculation[] = ['sum', 'average', 'median', 'min', 'max', 'range'];
/* The calculations that suit a property, by its type: the counts and the shares every type, three more dates and
   dates and times, and six more numbers. */
export const calculationsOf = (property: Pick<Property, 'type'>): readonly TableCalculation[] =>
  property.type === 'rollup' ? [] : calculationsOfValues(property.type);
/* the calculations of the values of a type, as a rollup calculates what it fetches too */
export const calculationsOfValues = (type: TablePropertyKind): readonly TableCalculation[] => [
  ...COUNTS,
  ...(type === 'date' || type === 'dateTime' ? OF_DATES : []),
  ...(type === 'number' ? OF_NUMBERS : []),
];
/* a number as the line of the calculations writes it: to two decimals, and no more than it has */
const rounded = (value: number): string => String(Math.round(value * 100) / 100);
const DAY = 86_400_000;
/* What the line under a column shows of some rows, which are the rows in sight or those of one group: a count, a
   share of the rows, a date as it is written, the days between two, or a number. Nothing for a calculation that does
   not suit the type of the property, and nothing where there is no date or number to work with. A row with several
   values counts each of them as a value. */
export function calculated(
  property: Property,
  rows: readonly Row[],
  calculation: TableCalculation,
): string | undefined {
  if (!calculationsOf(property).includes(calculation)) {
    return undefined;
  }
  const filled = rows.map(row => valueOf(row, property)).filter(value => !isEmpty(value));
  const values = filled.flatMap(value => (typeof value === 'object' ? value : [String(value)]));
  const share = (count: number): string => `${rows.length ? Math.round((100 * count) / rows.length) : 0}%`;
  switch (calculation) {
    case 'count-all':
      return String(rows.length);
    case 'count-values':
      return String(values.length);
    case 'count-unique':
      return String(new Set(values).size);
    case 'count-empty':
      return String(rows.length - filled.length);
    case 'count-not-empty':
      return String(filled.length);
    case 'percent-empty':
      return share(rows.length - filled.length);
    case 'percent-not-empty':
      return share(filled.length);
    case 'earliest':
    case 'latest':
    case 'date-range': {
      const moments = [...values].sort((a, b) => moment(a) - moment(b));
      const [first, last] = [moments[0], moments.at(-1)];
      if (first === undefined || last === undefined) {
        return undefined;
      }
      if (calculation !== 'date-range') {
        return calculation === 'earliest' ? first : last;
      }
      const days = Math.round((moment(last) - moment(first)) / DAY);
      return `${days} ${days === 1 ? 'day' : 'days'}`;
    }
    default: {
      const numbers = filled.filter(value => typeof value === 'number').sort((a, b) => a - b);
      const [least, most] = [numbers[0], numbers.at(-1)];
      if (least === undefined || most === undefined) {
        return undefined;
      }
      const sum = numbers.reduce((total, value) => total + value, 0);
      const middle = numbers.length / 2;
      switch (calculation) {
        case 'sum':
          return rounded(sum);
        case 'average':
          return rounded(sum / numbers.length);
        case 'median':
          return rounded(
            numbers.length % 2
              ? nth(numbers, Math.floor(middle))
              : (nth(numbers, middle - 1) + nth(numbers, middle)) / 2,
          );
        case 'min':
          return rounded(least);
        case 'max':
          return rounded(most);
        case 'range':
          return rounded(most - least);
      }
    }
  }
}
