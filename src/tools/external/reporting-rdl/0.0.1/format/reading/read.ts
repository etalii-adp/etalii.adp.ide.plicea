/* A report definition (.rdl) read from its text into the report every tool of reports shows (library-report): the one
   format of SQL Server Reporting Services, Power BI's paginated reports and the programs that write for them. Of the
   schemas since 2008 what is the same is read alike, by the names of the elements. */
import {
  type ChartKind,
  type ChartSaid,
  type LegendPlace,
  type SeriesSaid,
  type Slot,
  attributeOf,
  childOf,
  childrenOf,
  colourOf,
  saidAt,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { type XmlElement, elementsOf, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import { type Member, membersOf } from '../members';
import { kindOfType } from '../charts';
import { KINDS } from './read-items';
import { pointsOf } from '../units';
import { nonEmpty } from '../../../../../../core/platform/present';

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
/* What a chart says: its kind, its series, its titles and its look. */
export function chartIn(chart: XmlElement): ChartSaid {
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
    category: kind === 'time' ? '' : category?.group ? (nonEmpty(category.label) ?? by) : '',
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
/* What a gauge panel says, as a chart of one value. */
export function dialIn(panel: XmlElement): ChartSaid {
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
