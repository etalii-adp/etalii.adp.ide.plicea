/* A report definition (.rdl) read from its text into the report every tool of reports shows (library-report): the one
   format of SQL Server Reporting Services, Power BI's paginated reports and the programs that write for them. Of the
   schemas since 2008 what is the same is read alike, by the names of the elements. */
import { perhaps } from '../../../../../core/platform/present';
import {
  attributeOf,
  allOf,
  childOf,
  childrenOf,
  CHARTS,
  colourOf,
  partsOf,
  saidAt,
  readSheet,
  typeOf,
  under,
  type Box,
  type ChartKind,
  type ChartSaid,
  type ColumnSaid,
  type DataSet,
  type Field,
  type Finding,
  type Item,
  type LegendPlace,
  type Look,
  type Parameter,
  type Report,
  type Section,
  type SeriesSaid,
  type Sheet,
  type Slot,
  type TableSaid,
  type ValueKind,
} from '../../../../libraries/library-report/0.0.1/public';
import { elementsOf, readXml, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { kindOfType } from './charts';
import { isExpression, readExpression } from './expression';
import { membersOf, type Member } from './members';
import { pointsOf } from './units';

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
  } catch {
    /* one that cannot be read is said in the Problems */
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
function dataSetOf(root: XmlElement, set: XmlElement): DataSet {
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
function lookOf(element: XmlElement): Look {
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

const LEGENDS: ReadonlyArray<readonly [RegExp, LegendPlace]> = [
  [/^(?:top)/i, 'top'],
  [/^(?:bottom)/i, 'bottom'],
  [/^(?:left)/i, 'left'],
];
function legendOf(legend: XmlElement | undefined): LegendPlace {
  if (!legend || saidAt(legend, 'Hidden')?.toLowerCase() === 'true') {
    return 'none';
  }
  const place = saidAt(legend, 'Position') ?? 'RightTop';
  return LEGENDS.find(([is]) => is.test(place))?.[1] ?? 'right';
}
/* the members of a chart's hierarchy down to the last ones that split the data, each with what it is called */
export const chartMembers = (chart: XmlElement, hierarchy: string): Member[] =>
  membersOf(under(chart, `${hierarchy}/ChartMembers`), 'ChartMember', 'ChartMembers');
const deepest = (members: readonly Member[]): Member | undefined => {
  const [first] = members;
  return first && (deepest(first.members) ?? (first.group || first.label ? first : undefined));
};
export const seriesIn = (chart: XmlElement): XmlElement[] =>
  childrenOf(under(chart, 'ChartData/ChartSeriesCollection'), 'ChartSeries');
const axisOf = (chart: XmlElement, axes: string): XmlElement | undefined =>
  under(chart, `ChartAreas/ChartArea/${axes}/ChartAxis`);
/** The kind of chart a series is drawn as. */
export function seriesKind(chart: XmlElement, series: XmlElement): ChartKind {
  const kind = kindOfType(saidAt(series, 'Type') ?? 'Column', saidAt(series, 'Subtype') ?? 'Plain');
  const scalar = saidAt(axisOf(chart, 'ChartCategoryAxes'), 'Scalar')?.toLowerCase() === 'true';
  return kind === 'line' && scalar ? 'time' : kind;
}
const pointOf = (series: XmlElement): XmlElement | undefined => under(series, 'ChartDataPoints/ChartDataPoint');
const VALUES: ReadonlyArray<readonly [string, Slot]> = [
  ['Y', 'value'],
  ['X', 'x'],
  ['Size', 'size'],
  ['High', 'high'],
  ['Low', 'low'],
  ['Start', 'open'],
  ['End', 'close'],
];
function chartIn(chart: XmlElement): ChartSaid {
  const category = deepest(chartMembers(chart, 'ChartCategoryHierarchy'));
  const own = chartMembers(chart, 'ChartSeriesHierarchy');
  const group = own.find(one => one.group?.by.length);
  /* the series of a split chart are named under the group that splits it */
  const labels = group ? group.members : own;
  const all = seriesIn(chart);
  const kinds = all.map(one => seriesKind(chart, one));
  const kind = kinds[0] ?? 'column';
  const by = category?.group?.by[0] ?? '';
  const series = all.map((one, at): SeriesSaid => {
    const point = pointOf(one);
    const values: Partial<Record<Slot, string>> = {};
    for (const [name, slot] of VALUES) {
      const said = saidAt(point, `ChartDataPointValues/${name}`);
      if (said) {
        const bars = kinds[at] === 'gantt';
        values[bars && slot === 'low' ? 'start' : bars && slot === 'high' ? 'end' : slot] = said;
      }
    }
    if (kinds[at] === 'time' && by) {
      values.x = by;
    }
    const colour = saidAt(point, 'Style/Color') ?? saidAt(one, 'Style/Color');
    return {
      name: labels[at]?.label ?? attributeOf(one, 'Name') ?? `Series ${at + 1}`,
      values,
      ...(kinds[at] === kind ? {} : { kind: kinds[at] ?? kind }),
      ...(colour && colourOf(colour) ? { colour } : {}),
    };
  });
  const [across, up] = [axisOf(chart, 'ChartCategoryAxes'), axisOf(chart, 'ChartValueAxes')];
  const extent = (name: string): string => {
    const said = saidAt(up, name) ?? '';
    return /^(?:nan|auto)$/i.test(said) ? '' : said;
  };
  return {
    kind,
    data: saidAt(chart, 'DataSetName') ?? '',
    title: saidAt(chart, 'ChartTitles/ChartTitle/Caption') ?? '',
    category: kind === 'time' ? '' : category?.group ? category.label || by : '',
    group: group?.group?.by[0] ?? '',
    series,
    legend: legendOf(under(chart, 'ChartLegends/ChartLegend')),
    categoryTitle: saidAt(across, 'ChartAxisTitle/Caption') ?? '',
    valueTitle: saidAt(up, 'ChartAxisTitle/Caption') ?? '',
    min: extent('Minimum'),
    max: extent('Maximum'),
    format: saidAt(up, 'Style/Format') ?? '',
    labels: all.some(one => saidAt(pointOf(one), 'ChartDataLabel/Visible')?.toLowerCase() === 'true'),
    palette: childrenOf(childOf(chart, 'ChartCustomPaletteColors'), 'ChartCustomPaletteColor')
      .map(one => textOf(one).trim())
      .filter(one => colourOf(one)),
    ranges: [],
  };
}
/** The gauge of a panel that is shown, and the scale it has. */
export function gaugeIn(panel: XmlElement): { gauge: XmlElement; scale: XmlElement; radial: boolean } | undefined {
  for (const [list, one, own, radial] of [
    ['RadialGauges', 'RadialGauge', 'RadialScale', true],
    ['LinearGauges', 'LinearGauge', 'LinearScale', false],
  ] as const) {
    const gauge = under(panel, `${list}/${one}`);
    const scale = under(gauge, `GaugeScales/${own}`);
    if (gauge && scale) {
      return { gauge, scale, radial };
    }
  }
  return undefined;
}
const numberSaid = (said: string | undefined): number | undefined => {
  const value = Number(said?.replace(/^=/, ''));
  return said && Number.isFinite(value) ? value : undefined;
};
function dialIn(panel: XmlElement): ChartSaid {
  const found = gaugeIn(panel);
  const pointer = found && elementsOf(childOf(found.scale, 'GaugePointers') ?? found.scale)[0];
  const value = saidAt(pointer, 'GaugeInputValue/Value') ?? '';
  const colour = saidAt(pointer, 'Style/BackgroundColor');
  return {
    kind: found?.radial === false ? 'thermometer' : 'gauge',
    data: saidAt(panel, 'DataSetName') ?? '',
    title: saidAt(panel, 'GaugeLabels/GaugeLabel/Text') ?? '',
    category: '',
    group: '',
    series: [{ name: 'Value', values: value ? { value } : {}, ...(colour && colourOf(colour) ? { colour } : {}) }],
    legend: 'none',
    categoryTitle: '',
    valueTitle: '',
    min: saidAt(found?.scale, 'MinimumValue/Value') ?? '',
    max: saidAt(found?.scale, 'MaximumValue/Value') ?? '',
    format: saidAt(found?.scale, 'ScaleLabels/Style/Format') ?? saidAt(found?.scale, 'Style/Format') ?? '',
    labels: false,
    palette: [],
    ranges: childrenOf(childOf(found?.scale, 'ScaleRanges'), 'ScaleRange').flatMap(range => {
      const [from, to] = [numberSaid(saidAt(range, 'StartValue/Value')), numberSaid(saidAt(range, 'EndValue/Value'))];
      const own = colourOf(saidAt(range, 'Style/BackgroundColor'));
      return from === undefined || to === undefined ? [] : [{ from, to, ...(own ? { colour: own } : {}) }];
    }),
  };
}

/* ---- tables -------------------------------------------------------------------------------------------------------------- */

const contentOf = (cell: XmlElement | undefined): XmlElement | undefined =>
  elementsOf(childOf(cell, 'CellContents') ?? { ...NOTHING }).find(one => KINDS[one.local]);
const NOTHING: XmlElement = {
  kind: 'element',
  name: '',
  local: '',
  attributes: [],
  children: [],
  span: { start: 0, end: 0 },
  tag: { start: 0, end: 0 },
  line: 0,
  column: 0,
};
/* a table as its layout and its columns read it */
export interface Grid {
  readonly widths: readonly number[];
  readonly heights: readonly number[];
  /* what is in each cell of each row, with how many columns it goes over */
  readonly cells: ReadonlyArray<ReadonlyArray<{ readonly item?: XmlElement; readonly over: number }>>;
  readonly rows: readonly Member[];
  readonly columns: readonly Member[];
  /* the rows of the corner, above the headers of the rows */
  readonly corner: ReadonlyArray<
    ReadonlyArray<{ readonly item?: XmlElement; readonly over: number; readonly down: number }>
  >;
}
const span = (cell: XmlElement, name: string): number => Math.max(1, Number(saidAt(cell, `CellContents/${name}`)) || 1);
/** The columns, the rows and the cells of a table, as its body has them. */
export function gridOf(table: XmlElement): Grid {
  const body = childOf(table, 'TablixBody');
  const rows = childrenOf(childOf(body, 'TablixRows'), 'TablixRow');
  const contents = (cell: XmlElement): { item?: XmlElement; over: number } => {
    const item = contentOf(cell);
    return { ...(item ? { item } : {}), over: span(cell, 'ColSpan') };
  };
  return {
    widths: childrenOf(childOf(body, 'TablixColumns'), 'TablixColumn').map(one => pointsOf(saidAt(one, 'Width')) ?? 72),
    heights: rows.map(one => pointsOf(saidAt(one, 'Height')) ?? 18),
    cells: rows.map(row => childrenOf(childOf(row, 'TablixCells'), 'TablixCell').map(contents)),
    rows: membersOf(under(table, 'TablixRowHierarchy/TablixMembers'), 'TablixMember', 'TablixMembers'),
    columns: membersOf(under(table, 'TablixColumnHierarchy/TablixMembers'), 'TablixMember', 'TablixMembers'),
    corner: childrenOf(under(table, 'TablixCorner/TablixCornerRows'), 'TablixCornerRow').map(row =>
      childrenOf(row, 'TablixCornerCell').map(cell => ({ ...contents(cell), down: span(cell, 'RowSpan') })),
    ),
  };
}
/** How far the headers of a hierarchy reach: the size of each level that has one. */
export function headerSizes(members: readonly Member[]): number[] {
  const deep = members.map(one => {
    const inner = headerSizes(one.members);
    return one.header ? [one.header.size, ...inner] : inner;
  });
  return deep.reduce((most, one) => (one.length > most.length ? one : most), []);
}
export const leavesOf = (members: readonly Member[]): Member[] =>
  members.flatMap(one => (one.members.length ? leavesOf(one.members) : [one]));

/* what a table of columns is made of: which of its rows are the header, the group, the rows and the total */
export interface Parts {
  readonly header?: number;
  readonly groupRow?: number;
  readonly detail?: number;
  readonly total?: number;
  readonly by: string;
}
/** The header, the details, the groups and the totals of a table, where it is made of those; nothing where it is not. */
export function partsIn(grid: Grid): Parts | undefined {
  const plain = (member: Member | undefined): boolean =>
    !!member && !member.group && !member.members.length && !member.header;
  if (!grid.columns.every(plain) || grid.corner.length) {
    return undefined;
  }
  const at = grid.rows.findIndex(one => one.group);
  const group = grid.rows[at];
  if (
    !group ||
    at > 1 ||
    grid.rows.length - at > 2 ||
    !grid.rows.every((one, i) => i === at || plain(one)) ||
    group.header
  ) {
    return undefined;
  }
  const ends = {
    ...(at ? { header: 0 } : {}),
    ...(grid.rows.length - at === 2 ? { total: grid.heights.length - 1 } : {}),
  };
  if (!group.members.length) {
    return group.group?.by.length
      ? { ...ends, groupRow: at, by: group.group.by[0] ?? '' }
      : { ...ends, detail: at, by: '' };
  }
  const [first, second, more] = group.members;
  const details = second ?? first;
  if (
    more ||
    !details?.group ||
    details.group.by.length ||
    details.members.length ||
    details.header ||
    (second && !plain(first))
  ) {
    return undefined;
  }
  return group.group?.by.length
    ? { ...ends, ...(second ? { groupRow: at, detail: at + 1 } : { detail: at }), by: group.group.by[0] ?? '' }
    : undefined;
}
const ALIGNS = { left: 'left', center: 'center', right: 'right' } as const;
function tableIn(table: XmlElement): TableSaid | undefined {
  const grid = gridOf(table);
  const parts = partsIn(grid);
  if (!parts) {
    return undefined;
  }
  const main = parts.detail ?? parts.groupRow ?? 0;
  const box = (row: number | undefined, at: number): XmlElement | undefined =>
    row === undefined ? undefined : grid.cells[row]?.[at]?.item;
  if (grid.widths.some((_, at) => box(main, at)?.local !== 'Textbox' || (grid.cells[main]?.[at]?.over ?? 1) > 1)) {
    return undefined;
  }
  return {
    data: saidAt(table, 'DataSetName') ?? '',
    columns: grid.widths.map((width, at): ColumnSaid => {
      const cell = box(main, at) ?? NOTHING;
      const [head, foot] = [box(parts.header, at), box(parts.total, at)];
      const look = lookOf(cell);
      const align = perhaps(ALIGNS[(look.align ?? '').toLowerCase() as keyof typeof ALIGNS]);
      const total = foot?.local === 'Textbox' ? textIn(foot) : '';
      return {
        header: head?.local === 'Textbox' ? textIn(head) : '',
        value: textIn(cell),
        width,
        ...(align ? { align } : {}),
        ...(look.format ? { format: look.format } : {}),
        ...(total ? { total } : {}),
      };
    }),
    group: parts.by,
    summary: parts.detail === undefined,
  };
}

/* ---- the whole of it --------------------------------------------------------------------------------------------------------- */

/** The items in an element, from back to front: by their ZIndex, and else as they are written. */
export const stackedIn = (element: XmlElement | undefined): XmlElement[] =>
  elementsOf(childOf(element, 'ReportItems') ?? NOTHING)
    .filter(one => KINDS[one.local])
    .map(one => ({ one, z: Number(saidAt(one, 'ZIndex')) || 0 }))
    .sort((a, b) => a.z - b.z)
    .map(entry => entry.one);

const COUNTED = /^[A-Za-z_]\w*$/;
/** A report as the designer shows it, from the text of its file. */
export function readRdl(text: string): Report {
  const document = readXml(text);
  const { root } = document;
  const faultOf = (message: string, line = 1, column = 1): Report => ({
    text,
    title: '',
    about: '',
    page: { width: 612, height: 792, left: 72, right: 72, top: 72, bottom: 72 },
    sections: [],
    items: new Map(),
    data: [],
    parameters: [],
    findings: [],
    fault: { severity: 'error', message, line, column },
  });
  if (document.fault) {
    return faultOf(document.fault.message, document.fault.line, document.fault.column);
  }
  if (root?.local !== 'Report') {
    return faultOf(`The file is no report definition: it starts with <${root?.name ?? ''}> rather than <Report>.`);
  }
  const part = partOf(root);
  if (!childOf(part, 'Body')) {
    return faultOf('The report has no Body, which holds what it shows.');
  }
  const findings: Finding[] = [];
  const says = (severity: Finding['severity'], message: string, at: XmlElement, item?: string): void => {
    findings.push({ severity, message, line: at.line, column: at.column, ...(item === undefined ? {} : { item }) });
  };
  const data = childrenOf(childOf(root, 'DataSets'), 'DataSet').map(one => dataSetOf(root, one));
  const page = pageOf(root);
  const length = (name: string, or: number): number => pointsOf(saidAt(page, name)) ?? or;
  const items = new Map<string, Item>();
  const keyOf = (element: XmlElement): string => {
    const name = attributeOf(element, 'Name') ?? '';
    if (!name) {
      says(
        'error',
        `A ${KINDS[element.local]?.[1].toLowerCase() ?? 'part'} has no Name, which every item of a report has.`,
        element,
      );
      return `@${element.line}.${element.column}`;
    }
    if (items.has(name)) {
      says('error', `Two items are called "${name}": each has a name of its own.`, element, name);
      return `${name}@${element.line}`;
    }
    if (!COUNTED.test(name)) {
      says(
        'error',
        `"${name}" is no name of an item: it is made of letters, digits and _, and starts with a letter.`,
        element,
        name,
      );
    }
    return name;
  };
  const read = (
    element: XmlElement,
    section: string,
    from: { x: number; y: number },
    within?: string,
    fixed?: Box,
  ): void => {
    const [kind, what] = KINDS[element.local] ?? ['other', element.local];
    const key = keyOf(element);
    const at = (name: string): number => pointsOf(saidAt(element, name)) ?? 0;
    const [w, h] = [at('Width'), at('Height')];
    const box: Box = fixed ?? {
      x: from.x + at('Left') + Math.min(0, w),
      y: from.y + at('Top') + Math.min(0, h),
      width: Math.abs(w),
      height: Math.abs(h),
    };
    const chart =
      element.local === 'Chart' ? chartIn(element) : element.local === 'GaugePanel' ? dialIn(element) : undefined;
    const said = kind === 'text' ? textIn(element) : undefined;
    const table = element.local === 'Tablix' ? tableIn(element) : undefined;
    const unshown =
      kind === 'other'
        ? `${what} is kept in the file and not shown here.`
        : saidAt(element, 'Visibility/Hidden')?.toLowerCase() === 'true'
          ? 'It is hidden on the report.'
          : undefined;
    if (kind === 'other') {
      says('warning', `${what} "${key}" is kept in the file, but Plicea does not show it.`, element, key);
    }
    items.set(key, {
      key,
      kind,
      name: attributeOf(element, 'Name') ?? what,
      what: chart
        ? `${CHARTS[chart.kind].label}${chart.kind === 'gauge' || chart.kind === 'thermometer' ? '' : ' chart'}`
        : what,
      section,
      ...(within === undefined ? {} : { within }),
      box,
      ...(said === undefined ? {} : { text: said, says: saysOf(said) }),
      look: lookOf(element),
      ...(chart ? { chart } : {}),
      ...(table ? { table } : {}),
      ...(kind === 'image' ? { source: saidAt(element, 'Value') ?? '' } : {}),
      ...(fixed ? { fixed: true } : {}),
      ...(unshown ? { unshown } : {}),
      line: element.line,
    });
    if (chart?.data && !data.some(one => one.name === chart.data)) {
      says('error', `"${key}" shows the data set "${chart.data}", which the report does not have.`, element, key);
    }
    for (const child of stackedIn(element)) {
      read(child, section, box, key);
    }
    if (element.local === 'Tablix') {
      const set = saidAt(element, 'DataSetName');
      if (set && !data.some(one => one.name === set)) {
        says('error', `"${key}" shows the data set "${set}", which the report does not have.`, element, key);
      }
      cellsOf(element, box).forEach(({ item, box: cell }) => {
        read(item, section, box, key, cell);
      });
    }
  };
  const sections: Section[] = [];
  for (const [key, label] of [
    [HEADER, 'Page header'],
    [BODY, 'Body'],
    [FOOTER, 'Page footer'],
  ] as const) {
    const element = sectionIn(root, key);
    sections.push({
      key,
      label,
      height: element ? (pointsOf(saidAt(element, 'Height')) ?? 0) : 36,
      ...(element ? {} : { offered: true }),
    });
    for (const child of stackedIn(element)) {
      read(child, key, { x: 0, y: 0 });
    }
  }
  if (childrenOf(childOf(root, 'ReportSections'), 'ReportSection').length > 1) {
    says('warning', 'The report has several sections, of which Plicea shows the first.', root);
  }
  for (const set of data) {
    if (set.kept === 'query' && !set.sheet) {
      findings.push({
        severity: 'warning',
        message: `The rows of "${set.name}" are asked of ${set.query?.language === 'SQL' ? 'SQL Server' : `"${set.query?.language ?? ''}"`} by a report server. Give it sample rows in the view Table to see the report here.`,
        line: set.line,
        column: 1,
      });
    }
  }
  const fieldNames = new Set(data.flatMap(one => one.fields.map(field => field.name)));
  const parameters = childrenOf(childOf(root, 'ReportParameters'), 'ReportParameter').map((one): Parameter => ({
    name: attributeOf(one, 'Name') ?? '',
    type:
      ({ string: 'text', datetime: 'date', boolean: 'boolean' } as const)[
        (saidAt(one, 'DataType') ?? 'String').toLowerCase()
      ] ?? 'number',
    prompt: saidAt(one, 'Prompt') ?? '',
    value: saidAt(one, 'DefaultValue/Values/Value') ?? '',
  }));
  /* every expression is read once here, so that a mistake is said where it is written, shown or not */
  const owners = [...items.values()];
  for (const element of allOf(root)) {
    const [only] = element.children;
    const said = element.children.length === 1 && only?.kind === 'text' ? only.text : '';
    if (!isExpression(said) || element.local === 'CommandText' || element.local === 'Code' || said.trim() === '=') {
      continue;
    }
    const owner = owners.filter(one => one.line <= element.line).at(-1);
    try {
      for (const one of partsOf(readExpression(said))) {
        if (one.is === 'ref' && one.of === 'field' && !fieldNames.has(one.name)) {
          says(
            'error',
            `No data set of the report has a field "${one.name}", which ${said.trim().slice(0, 80)} asks for.`,
            element,
            owner?.key,
          );
        } else if (one.is === 'ref' && one.of === 'parameter' && !parameters.some(known => known.name === one.name)) {
          says(
            'error',
            `The report has no parameter "${one.name}", which ${said.trim().slice(0, 80)} asks for.`,
            element,
            owner?.key,
          );
        }
      }
    } catch (error) {
      says(
        'warning',
        `${said.trim().slice(0, 80)} is not understood here: ${(error as Error).message}`,
        element,
        owner?.key,
      );
    }
  }
  const margin = { left: length('LeftMargin', 0), right: length('RightMargin', 0) };
  return {
    text,
    title: attributeOf(root, 'Name') ?? '',
    about: saidAt(root, 'Description') ?? '',
    page: {
      width: length('PageWidth', 612),
      height: length('PageHeight', 792),
      ...margin,
      top: length('TopMargin', 0),
      bottom: length('BottomMargin', 0),
    },
    sections,
    items,
    data,
    parameters,
    findings,
  };
}

/** The items in the cells of a table as it is designed, each with where its cell is from the corner of the section. */
export function cellsOf(table: XmlElement, box: Box): Array<{ item: XmlElement; box: Box }> {
  const grid = gridOf(table);
  const [across, down] = [headerSizes(grid.rows), headerSizes(grid.columns)];
  const sum = (sizes: readonly number[]): number => sizes.reduce((all, one) => all + one, 0);
  const found: Array<{ item: XmlElement; box: Box }> = [];
  const put = (item: XmlElement | undefined, x: number, y: number, width: number, height: number): void => {
    if (item) {
      found.push({ item, box: { x: box.x + x, y: box.y + y, width, height } });
    }
  };
  grid.corner.forEach((row, r) => {
    row.forEach((cell, c) => {
      put(
        cell.item,
        sum(across.slice(0, c)),
        sum(down.slice(0, r)),
        sum(across.slice(c, c + cell.over)),
        sum(down.slice(r, r + cell.down)),
      );
    });
  });
  /* the headers of the groups: each as long as what is under it */
  const headers = (members: readonly Member[], sizes: readonly number[], upright: boolean): void => {
    let leaf = 0;
    const walk = (among: readonly Member[], before: number): void => {
      for (const one of among) {
        const from = leaf;
        const next = before + (one.header?.size ?? 0);
        if (one.members.length) {
          walk(one.members, next);
        } else {
          leaf++;
        }
        const [start, long] = [sum(sizes.slice(0, from)), sum(sizes.slice(from, leaf))];
        if (one.header) {
          if (upright) {
            put(one.header.item, before, sum(down) + start, one.header.size, long);
          } else {
            put(one.header.item, sum(across) + start, before, long, one.header.size);
          }
        }
      }
    };
    walk(members, 0);
  };
  headers(grid.columns, grid.widths, false);
  headers(grid.rows, grid.heights, true);
  grid.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      put(
        cell.item,
        sum(across) + sum(grid.widths.slice(0, c)),
        sum(down) + sum(grid.heights.slice(0, r)),
        sum(grid.widths.slice(c, c + cell.over)),
        grid.heights[r] ?? 18,
      );
    });
  });
  return found;
}
/** The element an item of the report is written as, by its key. */
export function elementNamed(root: XmlElement, key: string): XmlElement | undefined {
  return allOf(root).find(
    one => KINDS[one.local] && (attributeOf(one, 'Name') === key || `@${one.line}.${one.column}` === key),
  );
}
