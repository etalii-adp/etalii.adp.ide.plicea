import type { TableCalculation, TablePropertyKind } from '../document';
import { nth } from '../../../../../core/platform/present';
import { type Doc, type View, type Property, type Row, valueOf, isEmpty } from './query/values';
import { moment } from './query/rows';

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
