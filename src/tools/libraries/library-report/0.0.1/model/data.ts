/* The data of a report: fields and rows, read from CSV, JSON or XML, and written as CSV. */
import { elementsOf, readXml, textOf, type XmlElement } from '../../../library-xml/0.0.1/public';
import { typeOf, valueOf, type Value, type ValueKind } from './values';

export interface Field {
  readonly name: string;
  readonly type: ValueKind;
}
/* the rows as they are written, a text for each field */
export interface Sheet {
  readonly fields: readonly Field[];
  readonly rows: ReadonlyArray<readonly string[]>;
}
/* a row as the expressions read it */
export type Row = Readonly<Record<string, Value>>;

/** The rows of a sheet, each a value for each field. */
export const rowsOf = (sheet: Sheet): Row[] =>
  sheet.rows.map(row =>
    Object.fromEntries(sheet.fields.map((field, at) => [field.name, valueOf(row[at] ?? '', field.type)])),
  );

/** The cells of a CSV text, which are in quotes where they hold a separator, a quote or a line end. */
export function readCsv(text: string, separator = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let at = 0; at < source.length; at++) {
    const sign = source[at];
    if (quoted) {
      if (sign === '"' && source[at + 1] === '"') {
        cell += '"';
        at++;
      } else if (sign === '"') {
        quoted = false;
      } else {
        cell += sign;
      }
    } else if (sign === '"' && !cell) {
      quoted = true;
    } else if (sign === separator) {
      row.push(cell);
      cell = '';
    } else if (sign === '\n' || sign === '\r') {
      if (sign === '\r' && source[at + 1] === '\n') {
        at++;
      }
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else {
      cell += sign;
    }
  }
  if (cell || row.length) {
    rows.push([...row, cell]);
  }
  return rows.filter(one => one.length > 1 || one[0]?.trim());
}
const csvCell = (text: string, separator: string): string =>
  text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
/** Rows of cells as a CSV text. */
export const writeCsv = (rows: ReadonlyArray<readonly string[]>, separator = ','): string =>
  rows.map(row => row.map(cell => csvCell(cell, separator)).join(separator)).join('\n');

/** A sheet of cells of which the first row names the fields, each of the type its texts can be read as. */
export function sheetOf(cells: ReadonlyArray<readonly string[]>, known: readonly Field[] = []): Sheet {
  const [names = [], ...rows] = cells;
  const taken = new Set<string>();
  const fields = names.map((name, at): Field => {
    const texts = rows.map(row => row[at] ?? '');
    let own = name.trim() || `Column${at + 1}`;
    while (taken.has(own)) {
      own += '_';
    }
    taken.add(own);
    return { name: own, type: known.find(one => one.name === own)?.type ?? typeOf(texts) };
  });
  return { fields, rows: rows.map(row => fields.map((_, at) => row[at] ?? '')) };
}
/** The sheet of a text a person pasted or a file holds: apart by tabs, semicolons or commas, whichever its first line
    has most of. */
export function readSheet(text: string, known: readonly Field[] = []): Sheet {
  const [first = ''] = text.split(/\r?\n/, 1);
  const separator = ['\t', ';', ','].reduce(
    (best, one) => (first.split(one).length > first.split(best).length ? one : best),
    ',',
  );
  return sheetOf(readCsv(text, separator), known);
}
/** A sheet as a CSV text, its first line the names of the fields. */
export const csvOf = (sheet: Sheet): string => writeCsv([sheet.fields.map(field => field.name), ...sheet.rows]);

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const said = (value: unknown): string =>
  value === null || value === undefined
    ? ''
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value as string);
/** The cells of a list of objects in a JSON text, under a path of names as data.rows; the first row names them. */
export function readJson(text: string, path = ''): string[][] {
  let found: unknown = JSON.parse(text);
  for (const name of path.split('.').filter(one => one.trim())) {
    found = isObject(found) ? found[name.trim()] : undefined;
  }
  const list = (Array.isArray(found) ? found : isObject(found) ? [found] : []).filter(isObject);
  const names = [...new Set(list.flatMap(one => Object.keys(one)))];
  return [names, ...list.map(one => names.map(name => said(one[name])))];
}
/** The cells of the rows an XML element holds: its children, or theirs down to the first that repeat or hold texts,
    each by its attributes and the elements in it; the first row names them. */
export function cellsOfXml(element: XmlElement): string[][] {
  let rows = elementsOf(element);
  while (
    rows.length === 1 &&
    rows[0] &&
    elementsOf(rows[0]).some(one => elementsOf(one).length || one.attributes.length)
  ) {
    rows = elementsOf(rows[0]);
  }
  const cells = rows.map(
    row =>
      new Map<string, string>([
        ...row.attributes.filter(one => !one.name.startsWith('xmlns')).map(one => [one.name, one.value] as const),
        ...elementsOf(row).map(one => [one.local, textOf(one).trim()] as const),
      ]),
  );
  const names = [...new Set(cells.flatMap(one => [...one.keys()]))];
  return [names, ...cells.map(one => names.map(name => one.get(name) ?? ''))];
}
/** The cells of an XML text. */
export function readXmlRows(text: string): string[][] {
  const { root, fault } = readXml(text);
  if (fault || !root) {
    throw new Error(fault?.message ?? 'It holds no element.');
  }
  return cellsOfXml(root);
}
