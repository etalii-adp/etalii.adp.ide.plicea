/* A JasperReports report (.jrxml) read from its text into the report every tool of reports shows (library-report), in
   either form it is written in (dialect.ts). A length in it is a number of pixels, 72 to an inch, which is a point. */
import { type XmlElement, elementsOf, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type ChartKind,
  type ChartRange,
  type ChartSaid,
  type LegendPlace,
  type SeriesSaid,
  type Slot,
  attributeOf,
  childOf,
  childrenOf,
  colourOf,
  partsOf,
  saidAt,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { chartTypeOf, componentOf, kindOf, textPath } from './dialect-items';
import { isExpression, javaIn, quoted, readJava, splitOf, spoken } from '../expression';
import { attributeAt, chartPaths, dataForm } from './dialect';
import { MAIN } from './data';
import { kindFor, withoutDay } from '../charts';
import { nonEmpty } from '../../../../../../core/platform/present';
import { membersIn } from '../../../../../../core/platform/fields';
import { ignored } from '../../../../../../core/log';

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
  } catch (error) {
    /* one that cannot be read is said in the Problems */ ignored('reporting-jrxml/read')(error);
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
export const runOf = (run: XmlElement | undefined): string => nonEmpty(run && attributeOf(run, 'subDataset')) ?? MAIN;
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
/* What a chart element says: its kind, its series, its titles and its look. */
export function chartIn(element: XmlElement): ChartSaid {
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
      for (const [slot, name] of membersIn(form.values)) {
        const value = said(one, name);
        if (value) {
          values[slot] = value;
        }
      }
      return {
        name: group
          ? `Series ${at + 1}`
          : (nonEmpty(names[at]) ?? (dial || kind === 'pie' ? 'Value' : `Series ${at + 1}`)),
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
