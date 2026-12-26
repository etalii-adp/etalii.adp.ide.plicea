/* The data sets of a report: its own, which its sections go through row by row, and the ones its charts and tables run
   beside it. Rows are kept in the report as a text its CSV reader is made of, in a file beside it, or on a server the
   program that makes the real report asks; of the last a sample can be kept, for looking at the report here. */
import {
  attributeOf,
  childOf,
  childrenOf,
  isTrue,
  readCsv,
  readJson,
  readSheet,
  readXmlRows,
  rowsOf,
  saidAt,
  typeOf,
  compared,
  type DataSet,
  type Field,
  type Files,
  type Row,
  type Sheet,
  type Value,
  type ValueKind,
} from '../../../../libraries/library-report/0.0.1/public';
import { textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { comesTo, NOWHERE, type Where } from './evaluate';

/* what the data set of the report itself is called: it has no name in the file */
export const MAIN = 'Main';
/* the properties in which the sample rows of a data set are kept, and what the report is about */
export const SAMPLE = 'plicea.rows';
export const ABOUT = 'plicea.about';
const PREFIX = 'net.sf.jasperreports.';
export const READER = 'CSV_READER';
export const HEADED = 'CSV_USE_FIRST_ROW_AS_HEADER';

/** The element a data set is written in: the report itself for its own. */
export const heldBy = (root: XmlElement, name: string): XmlElement | undefined =>
  subsIn(root).find(one => attributeOf(one, 'name') === name) ?? (name === MAIN || !name ? root : undefined);
/** The data sets beside the report's own. */
export const subsIn = (root: XmlElement): XmlElement[] => [
  ...childrenOf(root, 'subDataset'),
  ...childrenOf(root, 'dataset'),
];
/** The query of a data set, by whichever name its form gives it. */
export const queryIn = (held: XmlElement): XmlElement | undefined =>
  childOf(held, 'queryString') ?? childOf(held, 'query');
/** A property of the report, a data set or an item. */
export function propertyOf(held: XmlElement | undefined, name: string): string | undefined {
  const found = childrenOf(held, 'property').find(one => attributeOf(one, 'name') === name);
  return found && (attributeOf(found, 'value') ?? textOf(found));
}
const parameterIn = (held: XmlElement, name: string): XmlElement | undefined =>
  childrenOf(held, 'parameter').find(one => attributeOf(one, 'name') === name);

const CLASSES: Readonly<Record<string, ValueKind>> = {
  String: 'text',
  Character: 'text',
  Object: 'text',
  Boolean: 'boolean',
  Date: 'date',
  Timestamp: 'date',
  Time: 'date',
  Instant: 'date',
  LocalDate: 'date',
  LocalDateTime: 'date',
  Integer: 'number',
  Long: 'number',
  Short: 'number',
  Byte: 'number',
  Double: 'number',
  Float: 'number',
  BigDecimal: 'number',
  BigInteger: 'number',
  Number: 'number',
};
/** The type of the values of a class of Java. */
export const typeOfClass = (name: string | undefined): ValueKind =>
  CLASSES[(name ?? 'java.lang.String').split('.').at(-1) ?? ''] ?? 'text';
const fieldsIn = (held: XmlElement): Array<Field & { readonly from: string }> =>
  childrenOf(held, 'field').map(one => {
    const name = attributeOf(one, 'name') ?? '';
    const from =
      propertyOf(one, `${PREFIX}csv.field.column.name`) ??
      propertyOf(one, `${PREFIX}json.field.expression`) ??
      propertyOf(one, `${PREFIX}xpath.field.expression`) ??
      saidAt(one, 'fieldDescription') ??
      saidAt(one, 'description');
    return { name, type: typeOfClass(attributeOf(one, 'class')), from: from || name };
  });

/* the sheet of the fields of a data set, out of cells whose first row names them */
function fitted(cells: ReadonlyArray<readonly string[]>, fields: ReturnType<typeof fieldsIn>): Sheet {
  const [names = [], ...rows] = cells;
  const at = fields.map(one => {
    const found = names.indexOf(one.from.replace(/^@/, ''));
    return found < 0 ? names.indexOf(one.name) : found;
  });
  return {
    fields: fields.map(({ name, type }) => ({ name, type })),
    rows: rows.map(row => at.map(place => row[place] ?? '')),
  };
}
const FORMS = { csv: 'csv', json: 'json', jsonql: 'json', xpath: 'xml', xpath2: 'xml', xml: 'xml' } as const;
/** What the CSV reader of a data set is made of, where that is a text of the report; undefined where it is not. */
function kept(held: XmlElement): string | undefined {
  const said = saidAt(parameterIn(held, READER), 'defaultValueExpression');
  if (!said) {
    return undefined;
  }
  try {
    const text = comesTo(said, NOWHERE);
    return typeof text === 'string' ? text : undefined;
  } catch {
    return undefined;
  }
}
const escapes = (said: string | undefined): string | undefined =>
  said?.replace(/\\t/g, '\t').replace(/\\n/g, '\n').replace(/\\r/g, '\r');
/** A data set as the designer shows it. */
export function dataSetOf(held: XmlElement, name: string): DataSet {
  const fields = fieldsIn(held);
  const query = queryIn(held);
  const language = query ? (attributeOf(query, 'language') ?? 'sql') : '';
  const text = query ? textOf(query).trim() : '';
  const base = { name, line: held.line, fields: fields.map((one): Field => ({ name: one.name, type: one.type })) };
  const form = FORMS[language.toLowerCase() as keyof typeof FORMS] as 'csv' | 'json' | 'xml' | undefined;
  const separator = escapes(propertyOf(held, `${PREFIX}csv.field.delimiter`)) || ',';
  if (form === 'csv') {
    const rows = kept(held);
    if (rows !== undefined) {
      return { ...base, kept: 'rows', sheet: fitted(readCsv(rows, separator), fields) };
    }
  }
  const path = form && propertyOf(held, `${PREFIX}${form}.source`);
  if (form && path) {
    return {
      ...base,
      kept: 'file',
      file: { path, form, ...(text ? { at: text } : {}), ...(form === 'csv' ? { separator } : {}) },
      query: { language, text },
    };
  }
  const sample = propertyOf(held, SAMPLE);
  return {
    ...base,
    kept: 'query',
    query: { language: language || 'the program that makes the report', text },
    ...(sample
      ? {
          sheet: fitted(
            (sheet => [sheet.fields.map(one => one.name), ...sheet.rows])(readSheet(sample)),
            fields.map(one => ({ ...one, from: one.name })),
          ),
          sample: true,
        }
      : {}),
  };
}
/** Every data set of a report: those its charts and tables run, and its own where it has one. */
export function dataSetsIn(root: XmlElement): DataSet[] {
  const own = queryIn(root) || childOf(root, 'field') ? [dataSetOf(root, MAIN)] : [];
  return [...subsIn(root).map(one => dataSetOf(one, attributeOf(one, 'name') ?? '')), ...own];
}

/** The rows of a data set as they are written: its own, those of a file beside the report, or its sample. */
export function sheetIn(root: XmlElement, data: DataSet, files: Files): Sheet {
  if (data.sheet) {
    return data.sheet;
  }
  const held = heldBy(root, data.name);
  if (!data.file || !held) {
    throw new Error(
      data.query?.text || data.fields.length
        ? `The rows of "${data.name}" are given by the program that makes the report. Give it sample rows to see it here.`
        : `"${data.name}" has no rows.`,
    );
  }
  const { path, form, at = '', separator } = data.file;
  const text = files(path);
  if (typeof text !== 'string') {
    throw new Error(text === null ? `"${path}" is on its way.` : `There is no file "${path}" beside the report.`);
  }
  const fields = fieldsIn(held);
  if (form === 'csv') {
    const cells = readCsv(text, separator);
    const names = propertyOf(held, `${PREFIX}csv.column.names`);
    const isHeaded = saidAt(parameterIn(held, HEADED), 'defaultValueExpression')?.includes('true');
    return fitted(names && !isHeaded ? [names.split(',').map(one => one.trim()), ...cells] : cells, fields);
  }
  const cells = form === 'json' ? readJson(text, at.replace(/^\$\.?/, '')) : readXmlRows(text);
  return fitted(cells, fields);
}
/** The files beside the report that its data is read from. */
export const filesOf = (data: readonly DataSet[]): string[] => [
  ...new Set(data.flatMap(one => (one.file && !/^[a-z]+:/i.test(one.file.path) ? [one.file.path] : []))),
];
/** The fields that are new to a data set, each of the type its texts can be read as. */
export const typed = (names: readonly string[], rows: ReadonlyArray<readonly string[]>): Field[] =>
  names.map((name, at) => ({ name, type: typeOf(rows.map(row => row[at] ?? '')) }));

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
  constructor(readonly how: string) {}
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
