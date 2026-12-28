/* How the rows of a data set are gone through: its groups, its variables, what each comes to, and the order. */
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import {
  type Row,
  type Sheet,
  type Value,
  attributeOf,
  childrenOf,
  compared,
  isTrue,
  rowsOf,
  saidAt,
} from '../../../../libraries/library-report/0.0.1/public';
import { NOWHERE, type Where, comesTo } from './evaluate';
import { READER } from './reading/data';

/* ---- going through the rows ------------------------------------------------------------------------------------------- */

/* an expression that stands in an element of one name in version 6 and of another in 7 */
export const expressionIn = (element: XmlElement | undefined, six: string): string | undefined =>
  saidAt(element, six) ?? saidAt(element, 'expression');
export interface GroupOf {
  readonly name: string;
  readonly by: string;
  readonly element: XmlElement;
}
/** The groups of a data set, from the outside in. */
export const groupsIn = (held: XmlElement): GroupOf[] =>
  childrenOf(held, 'group').map(element => ({
    name: attributeOf(element, 'name') ?? '',
    by: expressionIn(element, 'groupExpression') ?? '',
    element,
  }));

/* what a variable has come to so far */
class Reckoned {
  #sum = 0;
  #count = 0;
  #most: Value = null;
  readonly #seen = new Set<string>();
  readonly how: string;

  constructor(how: string) {
    this.how = how;
  }
  add(value: Value): void {
    if (this.how === 'Nothing') {
      this.#most = value;
      return;
    }
    if (this.how === 'First') {
      this.#most = this.#count ? this.#most : value;
      this.#count++;
      return;
    }
    if (value === null) {
      return;
    }
    this.#count++;
    if (this.how === 'DistinctCount') {
      this.#seen.add(value instanceof Date ? value.toISOString() : `${typeof value}:${String(value)}`);
    } else if (this.how === 'Lowest' || this.how === 'Highest') {
      const isNext =
        this.#most === null ||
        (this.how === 'Lowest' ? compared(value, this.#most) < 0 : compared(value, this.#most) > 0);
      this.#most = isNext ? value : this.#most;
    } else if (typeof value === 'number') {
      this.#sum += value;
    }
  }
  get value(): Value {
    switch (this.how) {
      case 'Count':
        return this.#count;
      case 'DistinctCount':
        return this.#seen.size;
      case 'Sum':
        return this.#count ? this.#sum : null;
      case 'Average':
        return this.#count ? this.#sum / this.#count : null;
      default:
        return this.#most;
    }
  }
}
interface VariableOf {
  readonly name: string;
  readonly how: string;
  readonly said: string | undefined;
  readonly first: string | undefined;
  readonly reset: string;
  readonly group: string;
}
/* The rows of a data set gone through one after another, with what its variables have come to at each. A new page and a
   new group start those that count for a page or a group anew. */
export class Run {
  readonly groups: readonly GroupOf[];
  readonly #variables: readonly VariableOf[];
  readonly #reckoned = new Map<string, Reckoned>();
  readonly #last = new Map<string, Value>();
  readonly #values = new Map<string, Value>();
  readonly #fields: ReadonlySet<string>;
  readonly #parameters: ReadonlyMap<string, Value>;
  readonly #at = new Map<string, Value>();
  #row: Row | undefined;
  #count = 0;
  constructor(held: XmlElement, parameters: ReadonlyMap<string, Value>) {
    this.groups = groupsIn(held);
    this.#fields = new Set(childrenOf(held, 'field').map(one => attributeOf(one, 'name') ?? ''));
    this.#parameters = parameters;
    this.#variables = childrenOf(held, 'variable').map(one => ({
      name: attributeOf(one, 'name') ?? '',
      how: attributeOf(one, 'calculation') ?? 'Nothing',
      said: expressionIn(one, 'variableExpression'),
      first: saidAt(one, 'initialValueExpression'),
      reset: attributeOf(one, 'resetType') ?? 'Report',
      group: attributeOf(one, 'resetGroup') ?? '',
    }));
    for (const one of this.#variables) {
      this.#start(one);
    }
    for (const name of ['PAGE_NUMBER', 'COLUMN_NUMBER']) {
      this.#values.set(name, 1);
    }
    for (const name of ['REPORT_COUNT', 'PAGE_COUNT', 'COLUMN_COUNT', ...this.groups.map(one => `${one.name}_COUNT`)]) {
      this.#values.set(name, 0);
    }
  }
  /* what holds now; it changes with the next row, and kept is what stays */
  get where(): Where {
    return { row: this.#row, fields: this.#fields, variables: this.#values, parameters: this.#parameters };
  }
  get kept(): Where {
    return { ...this.where, variables: new Map(this.#values) };
  }
  set(name: string, value: Value): void {
    this.#values.set(name, value);
  }
  #start(one: VariableOf): void {
    this.#reckoned.set(one.name, new Reckoned(one.how));
    this.#values.set(one.name, comesTo(one.first, this.where) ?? (one.how.endsWith('Count') ? 0 : null));
  }
  /* the row the report is at before anything is counted, for what stands above the rows */
  before(row: Row | undefined): void {
    this.#row = row;
  }
  /* the outermost group another row starts anew; -1 where it is in the same ones */
  changes(row: Row): number {
    if (!this.#count) {
      return this.groups.length ? 0 : -1;
    }
    const at = { ...this.where, row };
    return this.groups.findIndex(one => compared(comesTo(one.by, at), this.#at.get(one.name) ?? null) !== 0);
  }
  next(row: Row): void {
    const changed = this.changes(row);
    this.#row = row;
    if (changed >= 0) {
      for (const group of this.groups.slice(changed)) {
        this.#values.set(`${group.name}_COUNT`, 0);
        for (const one of this.#variables) {
          if (one.reset === 'Group' && one.group === group.name) {
            this.#start(one);
          }
        }
      }
    }
    this.#count++;
    for (const name of ['REPORT_COUNT', 'PAGE_COUNT', 'COLUMN_COUNT', ...this.groups.map(one => `${one.name}_COUNT`)]) {
      this.#values.set(name, Number(this.#values.get(name) ?? 0) + 1);
    }
    for (const one of this.#variables) {
      if (one.how === 'System' || !one.said) {
        continue;
      }
      if (one.reset === 'None') {
        this.#start(one);
      }
      const value = comesTo(one.said, this.where);
      const reckoned = this.#reckoned.get(one.name);
      this.#last.set(one.name, value);
      reckoned?.add(value);
      this.#values.set(one.name, reckoned?.value ?? null);
    }
    for (const group of this.groups) {
      this.#at.set(group.name, comesTo(group.by, this.where));
    }
  }
  /* a page or a column that starts with the row it is at */
  anew(reset: 'Page' | 'Column'): void {
    const counts = this.#count ? 1 : 0;
    this.#values.set('COLUMN_COUNT', counts);
    if (reset === 'Page') {
      this.#values.set('PAGE_COUNT', counts);
    }
    for (const one of this.#variables) {
      if (one.reset === 'Column' || (one.reset === 'Page' && reset === 'Page')) {
        this.#start(one);
        if (this.#last.has(one.name)) {
          const reckoned = this.#reckoned.get(one.name);
          reckoned?.add(this.#last.get(one.name) ?? null);
          this.#values.set(one.name, reckoned?.value ?? null);
        }
      }
    }
  }
}
/** What holds at each of the rows of a data set. */
export function steps(held: XmlElement, rows: readonly Row[], parameters: ReadonlyMap<string, Value>): Where[] {
  const run = new Run(held, parameters);
  return rows.map(row => {
    run.next(row);
    return run.kept;
  });
}
/** The rows of a sheet as the report reads them: those its filter lets through, in the order it sorts them in. */
export function sortedRows(held: XmlElement, sheet: Sheet, parameters: ReadonlyMap<string, Value>): Row[] {
  const filter = saidAt(held, 'filterExpression');
  const fields = new Set(sheet.fields.map(one => one.name));
  const rows = rowsOf(sheet).filter(row => !filter || isTrue(comesTo(filter, { ...NOWHERE, row, fields, parameters })));
  const by = childrenOf(held, 'sortField')
    .filter(one => (attributeOf(one, 'type') ?? 'Field') === 'Field')
    .map(one => ({
      name: attributeOf(one, 'name') ?? '',
      way: attributeOf(one, 'order') === 'Descending' ? -1 : 1,
    }));
  return by.length
    ? [...rows].sort(
        (a, b) =>
          by.map(one => one.way * compared(a[one.name] ?? null, b[one.name] ?? null)).find(found => found !== 0) ?? 0,
      )
    : rows;
}
/** The parameters of a report or a data set with the values they start with; those it is given come first. */
export function parametersOf(held: XmlElement, given: ReadonlyMap<string, Value> = new Map()): Map<string, Value> {
  const values = new Map<string, Value>([['REPORT_LOCALE', 'en'], ...given]);
  for (const one of childrenOf(held, 'parameter')) {
    const name = attributeOf(one, 'name') ?? '';
    if (values.has(name) || name === READER) {
      continue;
    }
    try {
      values.set(name, comesTo(saidAt(one, 'defaultValueExpression'), { ...NOWHERE, parameters: values }));
    } catch {
      /* a connection or another thing of the program that makes the report: nothing to look at here */
      values.set(name, null);
    }
  }
  return values;
}
