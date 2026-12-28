/* The data sets of a report: its own, which its sections go through row by row, and the ones its charts and tables run
   beside it. Rows are kept in the report as a text its CSV reader is made of, in a file beside it, or on a server the
   program that makes the real report asks; of the last a sample can be kept, for looking at the report here. */
import { type XmlElement, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type DataSet,
  type Field,
  type Files,
  type Sheet,
  type ValueKind,
  attributeOf,
  childOf,
  childrenOf,
  readCsv,
  readJson,
  readSheet,
  readXmlRows,
  saidAt,
  typeOf,
} from '../../../../../libraries/library-report/0.0.1/public';
import { NOWHERE, comesTo } from '../evaluate';
import { nonEmpty } from '../../../../../../core/platform/present';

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
    return { name, type: typeOfClass(attributeOf(one, 'class')), from: nonEmpty(from) ?? name };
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
  const separator = nonEmpty(escapes(propertyOf(held, `${PREFIX}csv.field.delimiter`))) ?? ',';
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
