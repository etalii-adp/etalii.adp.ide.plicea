/* Reads the data sets, the sections and the look and words of the items of an RDL file. */
import {
  type DataSet,
  type Field,
  type Item,
  type Look,
  type Sheet,
  type ValueKind,
  allOf,
  attributeOf,
  childOf,
  childrenOf,
  partsOf,
  readSheet,
  saidAt,
  typeOf,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { type XmlElement, elementsOf, readXml, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import { isExpression, readExpression } from '../expression';
import { ignored } from '../../../../../../core/log';

export const HEADER = 'header';
export const BODY = 'body';
export const FOOTER = 'footer';
/* the elements that are something on a report, and what each is called */
export const KINDS: Readonly<Record<string, readonly [kind: Item['kind'], what: string]>> = {
  Textbox: ['text', 'Text'],
  Chart: ['chart', 'Chart'],
  GaugePanel: ['chart', 'Gauge'],
  Tablix: ['table', 'Table'],
  Image: ['image', 'Picture'],
  Line: ['line', 'Line'],
  Rectangle: ['box', 'Rectangle'],
  Subreport: ['other', 'Report in the report'],
  Map: ['other', 'Map'],
  CustomReportItem: ['other', 'Item of another program'],
  List: ['other', 'List'],
  Table: ['other', 'Table'],
  Matrix: ['other', 'Matrix'],
};
/* where in the custom properties of a report the sample rows of a data set are kept */
export const SAMPLE = 'Plicea.Rows.';

/** The section of the report whose body, page and width are read: the first, or the report itself in an older one. */
export const partOf = (root: XmlElement): XmlElement => under(root, 'ReportSections/ReportSection') ?? root;
export const pageOf = (root: XmlElement): XmlElement | undefined => childOf(partOf(root), 'Page') ?? partOf(root);
/** The element a section of the report is. */
export function sectionIn(root: XmlElement, key: string): XmlElement | undefined {
  return key === BODY
    ? childOf(partOf(root), 'Body')
    : childOf(pageOf(root), key === HEADER ? 'PageHeader' : 'PageFooter');
}

/* what an expression says to a person: a field in brackets, what is measured of it, or that it is worked out */
export function saysOf(text: string): string {
  if (!isExpression(text)) {
    return text;
  }
  const split = splitOf(text);
  if (split) {
    return split.measure ? `[${split.measure}(${split.field})]` : `[${split.field}]`;
  }
  const found = /^=\s*(Globals|Parameters)!(\w+)(?:\.Value)?\s*$/i.exec(text);
  if (found) {
    return `[${found[1]?.toLowerCase() === 'globals' ? '&' : '@'}${found[2]}]`;
  }
  /* a text with something filled in: its words, and each part in brackets */
  try {
    const words: string[] = [];
    const parts = (expr: ReturnType<typeof readExpression>): boolean => {
      if (expr.is === 'both' && (expr.sign === '&' || expr.sign === '+')) {
        return parts(expr.left) && parts(expr.right);
      }
      if (expr.is === 'value') {
        words.push(String(expr.value ?? ''));
        return true;
      }
      const inner = partsOf(expr).filter(one => one.is === 'ref' && one.of !== 'name');
      const [first] = inner;
      words.push(first?.is === 'ref' ? `[${first.of === 'global' ? '&' : ''}${first.name}]` : '[…]');
      return true;
    };
    const expr = readExpression(text);
    if (expr.is === 'both' && (expr.sign === '&' || expr.sign === '+') && parts(expr)) {
      return words.join('');
    }
  } catch (error) {
    /* one that cannot be read is said in the Problems */ ignored('reporting-rdl/read-items')(error);
  }
  return '«Expr»';
}
const MEASURES: Readonly<Record<string, string>> = {
  sum: 'Sum',
  avg: 'Avg',
  count: 'Count',
  countdistinct: 'CountDistinct',
  min: 'Min',
  max: 'Max',
  first: 'First',
  last: 'Last',
};
/** The field and the measure an expression is made of, where it is only that. */
export function splitOf(expression: string): { field: string; measure: string } | undefined {
  if (!isExpression(expression)) {
    return undefined;
  }
  try {
    const expr = readExpression(expression);
    if (expr.is === 'ref' && expr.of === 'field') {
      return { field: expr.name, measure: '' };
    }
    const measure = expr.is === 'call' ? MEASURES[expr.name] : undefined;
    const over = expr.is === 'call' && expr.args.length === 1 ? expr.args[0] : undefined;
    return measure && over?.is === 'ref' && over.of === 'field' ? { field: over.name, measure } : undefined;
  } catch {
    return undefined;
  }
}

/* ---- the data ------------------------------------------------------------------------------------------------------- */

const TYPES: Readonly<Record<string, ValueKind>> = {
  string: 'text',
  char: 'text',
  guid: 'text',
  datetime: 'date',
  datetimeoffset: 'date',
  date: 'date',
  boolean: 'boolean',
};
const typeNamed = (name: string | undefined): ValueKind | undefined =>
  name ? (TYPES[name.replace(/^System\./, '').toLowerCase()] ?? 'number') : undefined;
export const PROVIDERS = ['XML', 'ENTERDATA'];

/* the rows of an XML text by the names of what is in each: the elements the fields are read from */
function xmlRows(xml: XmlElement, fields: readonly string[]): string[][] {
  const wanted = new Set(fields.map(one => one.replace(/^@/, '')));
  const rows = allOf(xml).filter(
    one =>
      elementsOf(one).some(child => wanted.has(child.local)) || one.attributes.some(found => wanted.has(found.name)),
  );
  return rows.map(row =>
    fields.map(field => {
      const name = field.replace(/^@/, '');
      const child = childOf(row, name);
      return child ? textOf(child).trim() : (attributeOf(row, name) ?? '');
    }),
  );
}
/* What a data set says, with its rows where the file holds them. */
export function dataSetOf(root: XmlElement, set: XmlElement): DataSet {
  const query = childOf(set, 'Query');
  const source = childrenOf(childOf(root, 'DataSources'), 'DataSource').find(
    one => attributeOf(one, 'Name') === saidAt(query, 'DataSourceName'),
  );
  const provider = saidAt(source, 'ConnectionProperties/DataProvider') ?? '';
  const command = saidAt(query, 'CommandText') ?? '';
  const name = attributeOf(set, 'Name') ?? '';
  const written = childrenOf(childOf(set, 'Fields'), 'Field').map(one => ({
    name: attributeOf(one, 'Name') ?? '',
    from: saidAt(one, 'DataField') ?? '',
    value: saidAt(one, 'Value'),
    type: typeNamed(saidAt(one, 'TypeName')),
  }));
  const plain = written.filter(one => one.value === undefined);
  const base = { name, line: set.line, reckoned: written.filter(one => one.value !== undefined).map(one => one.name) };
  const typed = (rows: ReadonlyArray<readonly string[]>): Sheet => ({
    fields: plain.map((one, at): Field => ({
      name: one.name,
      type: one.type ?? typeOf(rows.map(row => row[at] ?? '')),
    })),
    rows,
  });
  const all = (fields: readonly Field[]): Field[] =>
    written.map(one => fields.find(field => field.name === one.name) ?? { name: one.name, type: one.type ?? 'number' });
  if (PROVIDERS.includes(provider.toUpperCase()) && command.includes('<XmlData')) {
    const xml = readXml(command);
    const held = childOf(xml.root, 'XmlData');
    const sheet = typed(
      held && !xml.fault
        ? xmlRows(
            held,
            plain.map(one => one.from),
          )
        : [],
    );
    return { ...base, kept: 'rows', fields: all(sheet.fields), sheet };
  }
  const kept = childrenOf(childOf(root, 'CustomProperties'), 'CustomProperty').find(
    one => saidAt(one, 'Name') === SAMPLE + name,
  );
  const sample =
    kept &&
    readSheet(
      textOf(childOf(kept, 'Value') ?? kept),
      plain.map(one => ({ name: one.name, type: one.type ?? 'text' })),
    );
  /* the sample by the names of the fields, whatever order it is in */
  const sheet = typed(
    (sample?.rows ?? []).map(row =>
      plain.map(one => row[sample?.fields.findIndex(field => field.name === one.name) ?? -1] ?? ''),
    ),
  );
  return {
    ...base,
    kept: 'query',
    fields: all(sheet.fields),
    ...(sample ? { sheet, sample: true } : {}),
    query: { language: provider || 'another report', text: command },
  };
}

/* ---- what is on the report --------------------------------------------------------------------------------------------- */

function boolOf(said: string | undefined, yes: string): boolean | string | undefined {
  if (said === undefined || said.trimStart().startsWith('=')) {
    return said;
  }
  return said.toLowerCase() === yes || Number(said) >= 600;
}
/* the first of some elements that says something of a style */
const styled = (among: ReadonlyArray<XmlElement | undefined>, name: string): string | undefined =>
  among.map(one => saidAt(one, `Style/${name}`)).find(one => one !== undefined && one !== '');
/** The runs of words of a text box, each with the paragraph it is in. */
export function runsOf(box: XmlElement): Array<{ paragraph: XmlElement; run: XmlElement }> {
  return childrenOf(childOf(box, 'Paragraphs'), 'Paragraph').flatMap(paragraph =>
    childrenOf(childOf(paragraph, 'TextRuns'), 'TextRun').map(run => ({ paragraph, run })),
  );
}
/* The look of an item, by its style. */
export function lookOf(element: XmlElement): Look {
  const [first] = runsOf(element);
  const from = [first?.run, first?.paragraph, element];
  const look = {
    font: styled(from, 'FontFamily'),
    size: styled(from, 'FontSize'),
    bold: boolOf(styled(from, 'FontWeight'), 'bold'),
    italic: boolOf(styled(from, 'FontStyle'), 'italic'),
    underline: boolOf(styled(from, 'TextDecoration'), 'underline'),
    colour: styled(from, 'Color'),
    fill: styled([element], 'BackgroundColor'),
    align: styled(from, 'TextAlign'),
    valign: styled([element], 'VerticalAlign'),
    format: styled(from, 'Format'),
    lineColour: styled([element], 'Border/Color'),
    lineWidth: styled([element], 'Border/Style') === 'None' ? undefined : styled([element], 'Border/Width'),
  };
  return Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined));
}
/** What a text box says: its one expression, or its words, a line for each paragraph. */
export function textIn(box: XmlElement): string {
  const old = childOf(box, 'Value');
  if (old) {
    return textOf(old);
  }
  return childrenOf(childOf(box, 'Paragraphs'), 'Paragraph')
    .map(paragraph =>
      childrenOf(childOf(paragraph, 'TextRuns'), 'TextRun')
        .map(run => textOf(childOf(run, 'Value') ?? { kind: 'text', text: '', span: { start: 0, end: 0 } }))
        .join(''),
    )
    .join('\n');
}
