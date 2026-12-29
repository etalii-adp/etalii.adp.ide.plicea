/* The rows of a table that a view holds, in their order. */
import type { TableOperator, TablePropertyKind, TableCondition, TableFilter } from '../../document';
import {
  type Row,
  type Property,
  valueOf,
  isEmpty,
  held,
  listOf,
  textOf,
  type Doc,
  type Named,
  type TableValue,
  saidOf,
  type View,
  UNNAMED,
} from './values';
import type { DeepReadonly } from '../../../../../../core/platform/shapes';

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
export const moment = (written: string): number => {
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

/* What a rollup shows as a number, so that two compare: a number, a share or a count of days by its number, and a day or
   a moment by when it is; nothing for any other text. */
const FIGURE = /^(-?\d+(?:\.\d+)?)(?:%| days?)?$/;

const DATED = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/;

const figure = (text: string): number | undefined => {
  const number = FIGURE.exec(text)?.[1];
  const at = number === undefined ? (DATED.test(text) ? moment(text) : Number.NaN) : Number(number);
  return Number.isNaN(at) ? undefined : at;
};

/* What each row is sorted by for a rollup, which holds nothing itself: the first of what it shows, as numbers where
   every row that shows something shows one, and otherwise as a text ignoring case. A row it shows nothing for has none. */
function rolledKeys(rows: readonly Row[], property: Property, named: Named): ReadonlyMap<string, string | number> {
  const texts = rows.flatMap(row => {
    const first = named.rolled?.(property, row)[0];
    return first ? [[row.id, first] as const] : [];
  });
  const figures = texts.flatMap(([id, text]) => {
    const number = figure(text);
    return number === undefined ? [] : [[id, number] as const];
  });
  return new Map<string, string | number>(
    figures.length === texts.length ? figures : texts.map(([id, text]) => [id, text.toLowerCase()] as const),
  );
}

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

/* two keys of a rollup, which are both numbers or both texts */
const inOrder = (left: TableValue | undefined = '', right: TableValue | undefined = ''): number =>
  left < right ? -1 : left > right ? 1 : 0;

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
    if (!property) {
      return [];
    }
    const keys = property.type === 'rollup' ? rolledKeys(rows, property, named) : undefined;
    return [{ property, keys, descending: sort.direction === 'descending' }];
  });
  if (!sorts.length) {
    return rows;
  }
  return [...rows].sort((a, b) => {
    for (const { property, keys, descending } of sorts) {
      const [left, right] = keys ? [keys.get(a.id), keys.get(b.id)] : [valueOf(a, property), valueOf(b, property)];
      const [none, other] = property.type === 'checkbox' ? [false, false] : [isEmpty(left), isEmpty(right)];
      const order =
        none || other
          ? Number(none) - Number(other)
          : (keys ? inOrder(left, right) : compared(doc, a, b, property, named)) * (descending ? -1 : 1);
      if (order) {
        return order;
      }
    }
    return 0;
  });
}
