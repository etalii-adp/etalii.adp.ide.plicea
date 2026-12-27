/* A JasperReports report (.jrxml) read from its text into the report every tool of reports shows (library-report), in
   either form it is written in (dialect.ts). A length in it is a number of pixels, 72 to an inch, which is a point. */
import { perhaps } from '../../../../../core/platform/present';
import {
  attributeOf,
  childOf,
  childrenOf,
  CHARTS,
  colourOf,
  partsOf,
  saidAt,
  under,
  type Box,
  type ChartKind,
  type ChartRange,
  type ChartSaid,
  type ColumnSaid,
  type Finding,
  type Item,
  type PageSize,
  type LegendPlace,
  type Parameter,
  type Report,
  type Section,
  type SeriesSaid,
  type Slot,
  type TableSaid,
} from '../../../../libraries/library-report/0.0.1/public';
import { elementsOf, readXml, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { kindFor, withoutDay } from './charts';
import { ABOUT, dataSetsIn, groupsIn, heldBy, MAIN, propertyOf, READER, subsIn, typeOfClass } from './data';
import {
  attributeAt,
  bandOf,
  bandsIn,
  chartPaths,
  chartTypeOf,
  componentOf,
  dataForm,
  imagePath,
  itemsIn,
  kindOf,
  KINDS,
  numberIn,
  slotIn,
  textPath,
} from './dialect';
import { isExpression, javaIn, quoted, readJava, splitOf, spoken } from './expression';
import { isUuid } from '../disk/values';
import { lookOf } from './style';

/** What a text of the report says, as a person reads and types it. */
export function textIn(element: XmlElement): string {
  const said = under(element, textPath(element));
  const words = said ? textOf(said) : '';
  /* the words of a fixed text that look as an expression are none: they are said as the text they are */
  return kindOf(element) === 'staticText' ? (isExpression(words) ? `=${quoted(words)}` : words) : spoken(words);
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
  try {
    const words: string[] = [];
    const parts = (expr: ReturnType<typeof readJava>): void => {
      if (expr.is === 'both' && expr.sign === '+') {
        parts(expr.left);
        parts(expr.right);
      } else if (expr.is === 'value') {
        words.push(String(expr.value ?? ''));
      } else {
        const first = partsOf(expr).find(one => one.is === 'ref' && one.of !== 'name');
        words.push(first?.is === 'ref' ? `[${first.name}]` : '[…]');
      }
    };
    const expr = readJava(javaIn(text));
    if (expr.is === 'ref') {
      return `[${expr.name}]`;
    }
    if (expr.is === 'both' && expr.sign === '+') {
      parts(expr);
      return words.join('');
    }
  } catch {
    /* one that cannot be read is said in the Problems */
  }
  return '«Expr»';
}

/* ---- charts ------------------------------------------------------------------------------------------------------------ */

const isConstant = (said: string): boolean => {
  if (!isExpression(said)) {
    return true;
  }
  try {
    return !partsOf(readJava(javaIn(said))).some(one => one.is === 'ref' && ['field', 'variable'].includes(one.of));
  } catch {
    return true;
  }
};
const LEGENDS: Readonly<Record<string, LegendPlace>> = { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' };
/** The series of a chart, or its data where the values stand in the data itself. */
export function seriesIn(element: XmlElement): XmlElement[] {
  const paths = chartPaths(element);
  const data = under(element, paths.data);
  return data ? (paths.series ? childrenOf(data, paths.series) : [data]) : [];
}
/** The data set a chart runs: the report's own where it names none. */
export const runOf = (run: XmlElement | undefined): string => (run && attributeOf(run, 'subDataset')) || MAIN;
export const chartKindOf = (element: XmlElement): ChartKind => {
  if (kindOf(element) === 'spiderChart') {
    return 'radar';
  }
  const type = chartTypeOf(element);
  const { colours } = chartPaths(element, type);
  return kindFor(type, attributeAt(element, [colours, 'orientation']));
};
const numberSaid = (said: string | undefined): number | undefined => {
  const value = Number(spoken(said) || Number.NaN);
  return Number.isFinite(value) ? value : undefined;
};
/* the bands of colour of a dial: the parts of a meter, or how low and how high a thermometer goes */
function rangesOf(plot: XmlElement | undefined, seven: boolean): ChartRange[] {
  const rangeOf = (of: XmlElement | undefined, colour: string | undefined, label = ''): ChartRange[] => {
    const [from, to] = [numberSaid(saidAt(of, 'lowExpression')), numberSaid(saidAt(of, 'highExpression'))];
    return from === undefined || to === undefined
      ? []
      : [{ from, to, ...(colour ? { colour } : {}), ...(label ? { label } : {}) }];
  };
  const inner = childrenOf(plot, seven ? 'interval' : 'meterInterval').flatMap(one =>
    rangeOf(
      childOf(one, 'dataRange'),
      colourOf(attributeOf(one, seven ? 'backgroundColor' : 'color')),
      attributeOf(one, 'label'),
    ),
  );
  const levels: ReadonlyArray<readonly [string, string]> = [
    ['lowRange', '#008a17'],
    ['mediumRange', '#f2a600'],
    ['highRange', '#d92d20'],
  ];
  return [
    ...inner,
    ...levels.flatMap(([name, colour]) => rangeOf(under(plot, `${name}/dataRange`) ?? childOf(plot, name), colour)),
  ];
}
function chartIn(element: XmlElement): ChartSaid {
  const type = chartTypeOf(element);
  const paths = chartPaths(element, type);
  const form = dataForm(type, element.local === 'element' ? 7 : 6);
  const kind = chartKindOf(element);
  const dial = kind === 'gauge' || kind === 'thermometer';
  const said = (from: XmlElement | undefined, path: string): string => spoken(saidAt(from, path));
  const all = seriesIn(element);
  const names = all.map(one => (form.name ? said(one, form.name) : ''));
  const [only = ''] = names;
  /* one series whose name goes with the row is as many series as there are names */
  const group = all.length === 1 && !isConstant(only) ? only : '';
  const plot = under(element, paths.plot);
  const seven = element.local === 'element';
  return {
    kind,
    data: runOf(under(element, paths.run)),
    title: said(element, paths.title),
    subtitle: said(
      element,
      paths.title.replace(/chartTitle\/titleE|titleE/, seven ? 'subtitleE' : 'chartSubtitle/subtitleE'),
    ),
    category: form.category && kind !== 'time' ? withoutDay(kind, said(all[0], form.category)) : '',
    group,
    series: all.map((one, at): SeriesSaid => {
      const values: Partial<Record<Slot, string>> = {};
      for (const [slot, name] of Object.entries(form.values) as Array<[Slot, string]>) {
        const value = said(one, name);
        if (value) {
          values[slot] = value;
        }
      }
      return {
        name: group ? `Series ${at + 1}` : names[at] || (dial || kind === 'pie' ? 'Value' : `Series ${at + 1}`),
        values,
      };
    }),
    legend:
      dial || attributeAt(element, paths.legendShown) === 'false'
        ? 'none'
        : (LEGENDS[attributeAt(element, paths.legendPlace) ?? ''] ?? 'bottom'),
    categoryTitle: said(element, paths.acrossTitle),
    valueTitle: said(element, paths.upTitle),
    min: said(element, dial ? `${paths.plot}/dataRange/lowExpression` : paths.min),
    max: said(element, dial ? `${paths.plot}/dataRange/highExpression` : paths.max),
    format: attributeAt(element, dial ? [`${paths.plot}/valueDisplay`, 'mask'] : paths.upFormat) ?? '',
    /* a pie has its names beside its slices unless it says otherwise */
    labels: attributeAt(element, paths.labels) === 'true' || (kind === 'pie' && !attributeAt(element, paths.labels)),
    palette: childrenOf(under(element, paths.colours), 'seriesColor')
      .map(one => ({
        at: Number(attributeOf(one, paths.colourOrder)) || 0,
        colour: colourOf(attributeOf(one, 'color')) ?? '',
      }))
      .sort((a, b) => a.at - b.at)
      .map(one => one.colour)
      .filter(Boolean),
    ranges: dial ? rangesOf(plot, seven) : [],
  };
}

/* ---- tables -------------------------------------------------------------------------------------------------------------- */

/* the sections of a table from the top to the bottom; those of a group stand between, for each of its groups */
export const TABLE_PARTS = [
  'tableHeader',
  'columnHeader',
  'groupHeader',
  'detailCell',
  'groupFooter',
  'columnFooter',
  'tableFooter',
] as const;
export type TablePart = (typeof TABLE_PARTS)[number];
export interface CellIn {
  readonly cell: XmlElement;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /* the last of the columns it goes over */
  readonly column: number;
}
/* one row of a table as it is written: a part of it, or a part for one of its groups */
export interface TableRow {
  readonly part: TablePart;
  readonly group: string;
  readonly height: number;
  readonly cells: readonly CellIn[];
}
export interface Columns {
  readonly element: XmlElement;
  /* the columns that stand for themselves, from the left to the right, and whether all do */
  readonly leaves: readonly XmlElement[];
  readonly plain: boolean;
  readonly rows: readonly TableRow[];
  readonly data: string;
}
const isGroup = (column: XmlElement): boolean =>
  column.local === 'columnGroup' || attributeOf(column, 'kind') === 'group';
const columnsIn = (holder: XmlElement): XmlElement[] =>
  elementsOf(holder).filter(one => one.local === 'column' || one.local === 'columnGroup');
const leavesOf = (columns: readonly XmlElement[]): XmlElement[] =>
  columns.flatMap(one => (isGroup(one) ? leavesOf(columnsIn(one)) : [one]));
/** The columns, the rows and the cells of a table of a report. */
export function columnsOf(item: XmlElement): Columns | undefined {
  const table = kindOf(item) === 'table' ? componentOf(item) : undefined;
  if (!table) {
    return undefined;
  }
  const top = columnsIn(table);
  const leaves = leavesOf(top);
  const wide = (one: XmlElement): number => Number(attributeOf(one, 'width')) || 0;
  const cellOf = (column: XmlElement, part: TablePart, group: string): XmlElement | undefined => {
    if (!group) {
      return childOf(column, part);
    }
    const own = childrenOf(column, part).find(one => attributeOf(one, 'groupName') === group);
    return own && childOf(own, 'cell');
  };
  const rowOf = (part: TablePart, group: string): TableRow => {
    const cells: CellIn[] = [];
    let column = -1;
    const walk = (among: readonly XmlElement[], left: number, from: number): number => {
      let x = left;
      let height = 0;
      for (const one of among) {
        const cell = cellOf(one, part, group);
        const own = Number(cell && attributeOf(cell, 'height')) || 0;
        const width = isGroup(one) ? leavesOf(columnsIn(one)).reduce((sum, leaf) => sum + wide(leaf), 0) : wide(one);
        /* the footer of several columns stands below theirs, everything else of them above */
        const below = part.endsWith('Footer');
        const deep = isGroup(one) ? walk(columnsIn(one), x, from + (below ? 0 : own)) : 0;
        if (!isGroup(one)) {
          column++;
        }
        if (cell) {
          cells.push({ cell, x, y: from + (below ? deep : 0), width, height: own, column });
        }
        x += width;
        height = Math.max(height, own + deep);
      }
      return height;
    };
    return { part, group, height: walk(top, 0, 0), cells };
  };
  const groups = [
    ...new Set(
      [...leaves, ...top].flatMap(one =>
        [...childrenOf(one, 'groupHeader'), ...childrenOf(one, 'groupFooter')].map(
          own => attributeOf(own, 'groupName') ?? '',
        ),
      ),
    ),
  ];
  return {
    element: table,
    leaves,
    plain: top.length > 0 && !top.some(isGroup),
    rows: TABLE_PARTS.flatMap(part =>
      part === 'groupHeader'
        ? groups.map(group => rowOf(part, group))
        : part === 'groupFooter'
          ? [...groups].reverse().map(group => rowOf(part, group))
          : [rowOf(part, '')],
    ).filter(row => row.cells.length),
    data: runOf(childOf(table, 'datasetRun')),
  };
}
/** The one text of a cell, where that is all it holds. */
export function textOfCell(cell: XmlElement | undefined): XmlElement | undefined {
  const all = cell ? itemsIn(cell) : [];
  return all.length === 1 && ['staticText', 'textField'].includes(kindOf(all[0] ?? cell ?? NOTHING) ?? '')
    ? all[0]
    : undefined;
}
export const NOTHING: XmlElement = {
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
const ALIGNS = { left: 'left', center: 'center', right: 'right' } as const;
function tableIn(root: XmlElement, item: XmlElement): TableSaid | undefined {
  const table = columnsOf(item);
  const groups = [...new Set((table?.rows ?? []).flatMap(one => one.group || []))];
  if (!table?.plain || groups.length > 1 || table.leaves.some(one => !textOfCell(childOf(one, 'detailCell')))) {
    return undefined;
  }
  const [group] = groups;
  const by = group && groupsIn(heldBy(root, table.data) ?? root).find(one => one.name === group)?.by;
  return {
    data: table.data,
    columns: table.leaves.map((one): ColumnSaid => {
      const cell = textOfCell(childOf(one, 'detailCell')) ?? NOTHING;
      const [head, foot] = [textOfCell(childOf(one, 'columnHeader')), textOfCell(childOf(one, 'columnFooter'))];
      const look = lookOf(root, cell);
      const align = perhaps(ALIGNS[(look.align ?? '').toLowerCase() as keyof typeof ALIGNS]);
      const total = foot ? textIn(foot) : '';
      return {
        header: head ? textIn(head) : '',
        value: textIn(cell),
        width: Number(attributeOf(one, 'width')) || 0,
        ...(align ? { align } : {}),
        ...(look.format ? { format: look.format } : {}),
        ...(total ? { total } : {}),
      };
    }),
    group: spoken(by),
    summary: false,
  };
}

/* ---- the whole of it --------------------------------------------------------------------------------------------------------- */

/* an item of the report as it is written, with its key and where it lies */
export interface Found {
  readonly key: string;
  readonly element: XmlElement;
  readonly section: string;
  readonly within?: string;
  readonly box: Box;
  readonly fixed?: boolean;
  /* whether another item has the same uuid */
  readonly double?: boolean;
}
/** The key an item has by where it stands, where its uuid does not say it. */
export function itemsOf(root: XmlElement): Found[] {
  const all: Found[] = [];
  const taken = new Set<string>();
  const add = (
    element: XmlElement,
    path: string,
    section: string,
    from: { x: number; y: number },
    within?: string,
    fixed?: boolean,
  ): void => {
    const uuid = slotIn(element, 'uuid')?.toLowerCase() ?? '';
    const isOwn = isUuid(uuid) && !taken.has(uuid);
    const key = isOwn ? uuid : `@${path}`;
    taken.add(key);
    const box: Box = {
      x: from.x + numberIn(element, 'x'),
      y: from.y + numberIn(element, 'y'),
      width: numberIn(element, 'width'),
      height: numberIn(element, 'height'),
    };
    all.push({
      key,
      element,
      section,
      box,
      ...(within === undefined ? {} : { within }),
      ...(fixed ? { fixed } : {}),
      ...(isUuid(uuid) && !isOwn ? { double: true } : {}),
    });
    if (kindOf(element) === 'frame') {
      itemsIn(element).forEach((one, at) => {
        add(one, `${path}.${at}`, section, box, key, fixed);
      });
    }
    let y = box.y;
    for (const [r, row] of (columnsOf(element)?.rows ?? []).entries()) {
      for (const [c, cell] of row.cells.entries()) {
        itemsIn(cell.cell).forEach((one, at) => {
          add(one, `${path}.${r}.${c}.${at}`, section, { x: box.x + cell.x, y: y + cell.y }, key, true);
        });
      }
      y += row.height;
    }
  };
  for (const { key } of bandsIn(root)) {
    itemsIn(bandOf(root, key)).forEach((one, at) => {
      add(one, `${key}.${at}`, key, { x: 0, y: 0 });
    });
  }
  return all;
}
/** The element an item of the report is written as, by its key. */
export const elementNamed = (root: XmlElement, key: string): XmlElement | undefined =>
  itemsOf(root).find(one => one.key === key)?.element;

const whole = (root: XmlElement, name: string, or: number): number => {
  const said = Number(attributeOf(root, name) ?? Number.NaN);
  return Number.isFinite(said) ? said : or;
};
/** Whether a parameter is one a person is asked for. */
const isAsked = (one: XmlElement): boolean =>
  (attributeOf(one, 'isForPrompting') ?? attributeOf(one, 'forPrompting')) !== 'false' &&
  attributeOf(one, 'name') !== READER;
/** A report as the designer shows it, from the text of its file. */
export function readJrxml(text: string): Report {
  const document = readXml(text);
  const { root } = document;
  const faultOf = (message: string, line = 1, column = 1): Report => ({
    text,
    title: '',
    about: '',
    page: { width: 595, height: 842, left: 20, right: 20, top: 30, bottom: 30 },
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
  if (root?.local !== 'jasperReport') {
    return faultOf(
      `The file is no JasperReports report: it starts with <${root?.name ?? ''}> rather than <jasperReport>.`,
    );
  }
  const findings: Finding[] = [];
  const says = (severity: Finding['severity'], message: string, at: XmlElement, item?: string): void => {
    findings.push({ severity, message, line: at.line, column: at.column, ...(item === undefined ? {} : { item }) });
  };
  const data = dataSetsIn(root);
  const known = new Set([...data.map(one => one.name), MAIN]);
  const items = new Map<string, Item>();
  const counts = new Map<string, number>();
  for (const { key, element, section, within, box, fixed, double } of itemsOf(root)) {
    const kind = kindOf(element) ?? 'component';
    const [itemKind, what] = KINDS[kind] ?? ['other', 'Component'];
    const chart = itemKind === 'chart' ? chartIn(element) : undefined;
    const called = chart
      ? `${CHARTS[chart.kind].label}${chart.kind === 'gauge' || chart.kind === 'thermometer' ? '' : ' chart'}`
      : what;
    const count = (counts.get(called) ?? 0) + 1;
    counts.set(called, count);
    const own = slotIn(element, 'key');
    const name = own || `${called} ${count}`;
    const said = itemKind === 'text' ? textIn(element) : undefined;
    const table = kind === 'table' ? tableIn(root, element) : undefined;
    const isBreak = kind === 'break';
    const unshown = itemKind === 'other' && !isBreak ? `${what} is kept in the file and not shown here.` : undefined;
    if (unshown) {
      says('warning', `${what} "${name}" is kept in the file, but Plicea does not show it.`, element, key);
    }
    if (double) {
      says(
        'warning',
        `"${name}" has the uuid of another item, so it cannot be linked. Give it one of its own.`,
        element,
        key,
      );
    }
    if (kind === 'chart' && chartTypeOf(element) === 'multiAxis') {
      says('warning', `"${name}" has several axes, of which Plicea shows none.`, element, key);
    }
    items.set(key, {
      key,
      kind: itemKind,
      name,
      what: called,
      section,
      ...(within === undefined ? {} : { within }),
      box,
      ...(said === undefined ? {} : { text: said, says: saysOf(said) }),
      look: lookOf(root, element),
      ...(chart ? { chart } : {}),
      ...(table ? { table } : {}),
      ...(itemKind === 'image' ? { source: pictureIn(saidAt(element, imagePath(element))) } : {}),
      ...(fixed ? { fixed: true } : {}),
      ...(unshown ? { unshown } : {}),
      line: element.line,
    });
    const asks = chart?.data ?? columnsOf(element)?.data;
    if (asks !== undefined && !known.has(asks)) {
      says('error', `"${name}" shows the data set "${asks}", which the report does not have.`, element, key);
    }
    const style = slotIn(element, 'style');
    if (
      style &&
      !childrenOf(root, 'style').some(one => attributeOf(one, 'name') === style) &&
      !childOf(root, 'template')
    ) {
      says('error', `"${name}" has the style "${style}", which the report does not have.`, element, key);
    }
  }
  const sections: Section[] = bandsIn(root).map(({ key, label, offered }) => ({
    key,
    label,
    height: offered ? 40 : Number(attributeOf(bandOf(root, key) ?? NOTHING, 'height')) || 0,
    ...(offered ? { offered } : {}),
  }));
  for (const set of data) {
    if (set.kept === 'query' && !set.sheet && (set.query?.text || set.fields.length)) {
      findings.push({
        severity: 'warning',
        message: `The rows of "${set.name}" are given by the program that makes the report. Give it sample rows in the view Table to see the report here.`,
        line: set.line,
        column: 1,
      });
    }
  }
  const type = attributeOf(root, 'whenNoDataType') ?? 'NoPages';
  if (!data.some(one => one.name === MAIN) && /^(?:NoPages|BlankPage)$/.test(type) && items.size) {
    says(
      'warning',
      'The report has no rows of its own, and JasperReports makes no pages of one. Set whenNoDataType="AllSectionsNoDetail" on <jasperReport> to have them made.',
      root,
    );
  }
  expressionsChecked(root, items, says);
  const page = {
    width: whole(root, 'pageWidth', 595),
    height: whole(root, 'pageHeight', 842),
    left: whole(root, 'leftMargin', 20),
    right: whole(root, 'rightMargin', 20),
    top: whole(root, 'topMargin', 30),
    bottom: whole(root, 'bottomMargin', 30),
  };
  roomChecked(root, page, sections, items, says);
  return {
    text,
    title: attributeOf(root, 'name') ?? '',
    about: propertyOf(root, ABOUT) ?? '',
    page,
    sections,
    items,
    data,
    parameters: childrenOf(root, 'parameter')
      .filter(isAsked)
      .map((one): Parameter => ({
        name: attributeOf(one, 'name') ?? '',
        type: typeOfClass(attributeOf(one, 'class')),
        prompt: saidAt(one, 'parameterDescription') ?? saidAt(one, 'description') ?? '',
        value: spoken(saidAt(one, 'defaultValueExpression')),
      })),
    findings,
  };
}

/* a picture that is written in the report: the bytes its expression makes an input stream of */
const BYTES = /Base64\s*\.\s*(?:getDecoder|getMimeDecoder)\s*\(\s*\)\s*\.\s*decode\s*\(/;
const TYPES: ReadonlyArray<readonly [start: string, type: string]> = [
  ['iVBOR', 'image/png'],
  ['/9j/', 'image/jpeg'],
  ['R0lG', 'image/gif'],
  ['Qk', 'image/bmp'],
  ['UklG', 'image/webp'],
  ['PHN2', 'image/svg+xml'],
  ['PD94', 'image/svg+xml'],
];
/** Where a picture is read from: an address, an expression, or, of one kept in the report, all of it as an address. */
export function pictureIn(said: string | undefined): string {
  const java = said ?? '';
  if (!BYTES.test(java)) {
    return spoken(java);
  }
  const bytes = [...java.matchAll(/"([A-Za-z0-9+/=\s]*)"/g)].map(one => one[1]).join('');
  const type = TYPES.find(([start]) => bytes.startsWith(start))?.[1] ?? 'image/png';
  return `data:${type};base64,${bytes}`;
}

/* the names every report knows without declaring them */
const VARIABLES = [
  'PAGE_NUMBER',
  'COLUMN_NUMBER',
  'REPORT_COUNT',
  'PAGE_COUNT',
  'COLUMN_COUNT',
  'MASTER_CURRENT_PAGE',
  'MASTER_TOTAL_PAGES',
  'ROW_NUMBER',
];
const PARAMETERS =
  /^(?:REPORT_|SORT_FIELDS$|FILTER$|IS_IGNORE_PAGINATION$|JASPER_REPORT$|SUBREPORT_DIR$|CSV_|JSON_|XML_)/;
/** The data set an element of the report is worked out in: that of the chart or the table it is in, or its own. */
export function scopesIn(root: XmlElement): Map<XmlElement, string> {
  const scopes = new Map<XmlElement, string>();
  const walk = (element: XmlElement, scope: string): void => {
    let own = scope;
    if (subsIn(root).includes(element)) {
      own = attributeOf(element, 'name') ?? '';
    } else if (kindOf(element) === 'chart' || kindOf(element) === 'spiderChart') {
      const paths = chartPaths(element);
      const data = under(element, paths.data);
      const run = under(element, paths.run);
      if (data && run) {
        scopes.set(data, runOf(run));
      }
    } else if (kindOf(element) === 'table') {
      own = columnsOf(element)?.data ?? scope;
    }
    own = scopes.get(element) ?? own;
    scopes.set(element, own);
    for (const one of elementsOf(element)) {
      /* what a run is given is worked out where it is run from */
      walk(one, one.local === 'datasetRun' ? scope : own);
    }
  };
  walk(root, MAIN);
  return scopes;
}
/* what reaches out of its section or off the page: JasperReports makes no report of it */
function roomChecked(
  root: XmlElement,
  page: PageSize,
  sections: readonly Section[],
  items: ReadonlyMap<string, Item>,
  says: (severity: Finding['severity'], message: string, at: XmlElement, item?: string) => void,
): void {
  const high = new Map(sections.filter(one => !one.offered).map(one => [one.key, one.height]));
  for (const { key, element } of itemsOf(root)) {
    const item = items.get(key);
    const room = high.get(item?.section ?? '');
    if (item && !item.within && room !== undefined && item.box.y + item.box.height > room) {
      says(
        'error',
        `"${item.name}" reaches below its section, which JasperReports refuses. Make the section higher or move it up.`,
        element,
        key,
      );
    }
  }
  const of = (key: string): number => high.get(key) ?? 0;
  const around = page.top + page.bottom;
  const always = around + of('pageHeader') + of('columnHeader') + of('columnFooter') + of('pageFooter');
  for (const { key, label, height } of sections.filter(one => !one.offered)) {
    const isAlone =
      ['background', 'summary', 'noData'].includes(key) ||
      (key === 'title' &&
        ['true'].includes(attributeOf(root, 'isTitleNewPage') ?? attributeOf(root, 'titleNewPage') ?? ''));
    const isBody = isAlone || key === 'title' || /^(?:detail|group)/.test(key);
    const needs = height + (isAlone ? around : always);
    if (isBody && needs > page.height) {
      says(
        'error',
        `The section "${label}" is ${needs - page.height} points too high for the page, which JasperReports refuses.`,
        bandOf(root, key) ?? root,
      );
    }
  }
}
function expressionsChecked(
  root: XmlElement,
  items: ReadonlyMap<string, Item>,
  says: (severity: Finding['severity'], message: string, at: XmlElement, item?: string) => void,
): void {
  const holds = new Map<XmlElement, string>();
  for (const one of itemsOf(root)) {
    holds.set(one.element, one.key);
  }
  const names = new Map<string, { fields: Set<string>; variables: Set<string>; parameters: Set<string> }>();
  const namesOf = (scope: string): { fields: Set<string>; variables: Set<string>; parameters: Set<string> } => {
    let found = names.get(scope);
    if (!found) {
      const held = heldBy(root, scope);
      const all = (local: string): string[] => childrenOf(held, local).map(one => attributeOf(one, 'name') ?? '');
      found = {
        fields: new Set(all('field')),
        variables: new Set([...VARIABLES, ...all('variable'), ...all('group').map(one => `${one}_COUNT`)]),
        parameters: new Set(all('parameter')),
      };
      names.set(scope, found);
    }
    return found;
  };
  const scopes = scopesIn(root);
  const walk = (element: XmlElement, item: string | undefined): void => {
    const own = holds.get(element) ?? item;
    if (/expression$/i.test(element.local) && !elementsOf(element).length) {
      const java = textOf(element).trim();
      const on = own === undefined ? '' : ` in "${items.get(own)?.name ?? own}"`;
      const scope = scopes.get(element) ?? MAIN;
      if (java && !BYTES.test(java)) {
        try {
          for (const one of partsOf(readJava(java))) {
            if (one.is !== 'ref') {
              continue;
            }
            const { fields, variables, parameters } = namesOf(scope);
            const among =
              one.of === 'field'
                ? fields
                : one.of === 'variable'
                  ? variables
                  : one.of === 'parameter'
                    ? parameters
                    : undefined;
            /* a text on the page reads the rows of the report itself, whatever other data sets there are */
            const other =
              scope === MAIN && ['field', 'variable'].includes(one.of)
                ? subsIn(root)
                    .map(held => attributeOf(held, 'name') ?? '')
                    .find(name => namesOf(name).fields.has(splitOf(`$V{${one.name}}`)?.field ?? one.name))
                : undefined;
            const hint = other
              ? ` The data set "${other}" has it, for a table or a chart: outside those a report reads the data set "${MAIN}".`
              : '';
            if (among && !among.has(one.name) && !(one.of === 'parameter' && PARAMETERS.test(one.name))) {
              says(
                'error',
                one.of === 'field'
                  ? `The data set "${scope}" has no field "${one.name}", which is asked for${on}.${hint}`
                  : `There is no ${one.of} "${one.name}", which is asked for${on}.${hint}`,
                element,
                own,
              );
            }
          }
        } catch (error) {
          /* what cannot be read here may still be good Java, which the program that makes the report reads */
          says('warning', `An expression${on} is not worked out here: ${(error as Error).message}`, element, own);
        }
      }
    }
    for (const one of elementsOf(element)) {
      walk(one, own);
    }
  };
  walk(root, undefined);
}
