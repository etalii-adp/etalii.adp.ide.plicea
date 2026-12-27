/* The elements of a report definition as they are written new: a text, a chart, a gauge, a table and the shapes, each
   as Report Builder writes it. Lengths are written in the unit of the file. */
import { perhaps } from '../../../../../core/platform/present';
import {
  said,
  tag,
  type ChartKind,
  type ChartSaid,
  type ColumnSaid,
  type LegendPlace,
  type SeriesSaid,
  type Slot,
  type TableSaid,
} from '../../../../libraries/library-report/0.0.1/public';
import { elementOf, TYPES } from './charts';
import { isExpression } from './expression';

/* a name nobody has yet, and a length in the unit of the file */
export interface Pen {
  readonly name: (like: string) => string;
  readonly length: (points: number) => string;
}
const line = (side: string, width: string, colour: string): string =>
  tag(side, {}, said('Color', colour), said('Style', 'Solid'), said('Width', width));
export const LINE = '#8a919e';
export const PADDING = ['Left', 'Right', 'Top', 'Bottom'].map(side => said(`Padding${side}`, '2pt'));

/** What a text box says, as its paragraphs: each line one of its own, an expression in one. */
export function paragraphs(text: string, run = '', paragraph = ''): string {
  const lines = isExpression(text) ? [text] : text.split(/\r?\n/);
  const style = (inner: string): string => (inner ? tag('Style', {}, ...inner.split('\n')) : tag('Style', {}));
  return tag(
    'Paragraphs',
    {},
    ...lines.map(one =>
      tag('Paragraph', {}, tag('TextRuns', {}, tag('TextRun', {}, said('Value', one), style(run))), style(paragraph)),
    ),
  );
}
export interface TextStyle {
  readonly run?: readonly string[];
  readonly align?: string;
  readonly box?: readonly string[];
}
/** A text box, with what it says and looks like. */
export function textbox(name: string, text: string, style: TextStyle, ...place: readonly string[]): string {
  return tag(
    'Textbox',
    { Name: name },
    said('CanGrow', 'true'),
    said('KeepTogether', 'true'),
    paragraphs(text, (style.run ?? []).join('\n'), style.align ? said('TextAlign', style.align) : ''),
    ...place,
    tag('Style', {}, ...(style.box ?? []), ...PADDING),
  );
}

/* ---- charts --------------------------------------------------------------------------------------------------------- */

const SMALL = [said('FontSize', '8pt'), said('Color', '#4a5160')];
const caption = (name: string, text: string, size: string): string =>
  tag(
    'ChartTitle',
    { Name: name },
    said('Caption', text),
    tag('Style', {}, said('FontSize', size), said('FontWeight', 'Bold'), said('TextAlign', 'Left')),
    said('Position', 'TopLeft'),
  );
export const titles = (title: string): string => tag('ChartTitles', {}, caption('Default', title, '11pt'));
const LEGENDS: Readonly<Record<Exclude<LegendPlace, 'none'>, readonly [string, string]>> = {
  top: ['TopLeft', 'Row'],
  bottom: ['BottomLeft', 'Row'],
  left: ['LeftTop', 'Column'],
  right: ['RightTop', 'Column'],
};
/** The legend of a chart where it is asked for; nothing where it has none. */
export function legends(place: LegendPlace): string {
  const [position, layout] = LEGENDS[place === 'none' ? 'right' : place];
  return tag(
    'ChartLegends',
    {},
    tag(
      'ChartLegend',
      { Name: 'Default' },
      tag('Style', {}, ...SMALL),
      said('Position', position),
      said('Layout', layout),
      place === 'none' && said('Hidden', 'true'),
    ),
  );
}
export const palette = (colours: readonly string[]): string =>
  tag('ChartCustomPaletteColors', {}, ...colours.map(one => said('ChartCustomPaletteColor', one)));
const group = (name: string, by: string): string =>
  tag('Group', { Name: name }, tag('GroupExpressions', {}, said('GroupExpression', by)));
/* the members of the categories, or of the series: one for each group, or one that is there once */
const member = (pen: Pen, name: string, by: string, label: string): string =>
  by
    ? tag('ChartMember', {}, group(pen.name(name), by), said('Label', label))
    : tag('ChartMember', {}, said('Label', label));
export const categoryOf = (chart: ChartSaid): string =>
  chart.category || (chart.kind === 'time' ? (chart.series[0]?.values.x ?? '') : '');
export const categories = (pen: Pen, name: string, chart: ChartSaid): string =>
  tag(
    'ChartCategoryHierarchy',
    {},
    tag('ChartMembers', {}, member(pen, `${name}_Category`, categoryOf(chart), categoryOf(chart) || ' ')),
  );
/** What makes the series of a chart: each value, or each group of the rows. */
export function seriesMembers(pen: Pen, name: string, chart: ChartSaid): string {
  const own = chart.series.map(one => member(pen, '', '', one.name));
  return tag(
    'ChartSeriesHierarchy',
    {},
    tag(
      'ChartMembers',
      {},
      ...(chart.group
        ? [
            chart.series.length > 1
              ? tag(
                  'ChartMember',
                  {},
                  group(pen.name(`${name}_Series`), chart.group),
                  tag('ChartMembers', {}, ...own),
                  said('Label', chart.group),
                )
              : member(pen, `${name}_Series`, chart.group, chart.group),
          ]
        : own),
    ),
  );
}
const nameOf = (text: string, at: number, taken: Set<string>): string => {
  const plain = isExpression(text) ? '' : (text.match(/[A-Za-z0-9]+/g) ?? []).join('_');
  const like = /^[A-Za-z]/.test(plain) ? plain : `Series${at + 1}`;
  let own = like;
  for (let more = 2; taken.has(own); more++) {
    own = `${like}${more}`;
  }
  taken.add(own);
  return own;
};
/* the element of a value of a point: that of a bar in time goes from Low to High */
const values = (kind: ChartKind, one: SeriesSaid): string[] =>
  (Object.entries(one.values) as Array<[Slot, string]>)
    .filter(([slot, value]) => value && !(kind === 'time' && slot === 'x'))
    .map(([slot, value]) => said(elementOf(slot), value));
/** The series of a chart with the expressions of their points. */
export function chartData(chart: ChartSaid): string {
  const taken = new Set<string>();
  return tag(
    'ChartData',
    {},
    tag(
      'ChartSeriesCollection',
      {},
      ...chart.series.map((one, at) => {
        const kind = one.kind ?? chart.kind;
        const [type, subtype] = perhaps(TYPES[kind as keyof typeof TYPES]) ?? TYPES.column;
        const lines = type === 'Line' || kind === 'radar';
        return tag(
          'ChartSeries',
          { Name: nameOf(one.name, at, taken) },
          tag(
            'ChartDataPoints',
            {},
            tag(
              'ChartDataPoint',
              {},
              tag('ChartDataPointValues', {}, ...values(kind, one)),
              tag(
                'ChartDataLabel',
                {},
                tag('Style', {}, ...SMALL),
                chart.labels && said('Visible', 'true'),
                chart.labels && said('UseValueAsLabel', 'true'),
              ),
              tag(
                'Style',
                {},
                lines && tag('Border', {}, said('Width', '1.5pt')),
                !!one.colour && said('Color', one.colour),
              ),
              tag(
                'ChartMarker',
                {},
                type === 'Scatter' && kind !== 'bubble' && said('Type', 'Circle'),
                tag('Style', {}),
              ),
            ),
          ),
          said('Type', type),
          subtype !== 'Plain' && said('Subtype', subtype),
          tag('Style', {}),
          said('ValueAxisName', 'Primary'),
          said('CategoryAxisName', 'Primary'),
        );
      }),
    ),
  );
}
const axis = (title: string, format: string, ...more: ReadonlyArray<string | false>): string =>
  tag(
    'ChartAxis',
    { Name: 'Primary' },
    tag('Style', {}, ...SMALL, !!format && said('Format', format)),
    tag('ChartAxisTitle', {}, said('Caption', title), tag('Style', {}, ...SMALL)),
    ...more,
    tag('ChartMajorTickMarks', {}, said('Enabled', 'False')),
  );
/** A chart, or a gauge, as it is written in the file. */
export function chartMarkup(pen: Pen, name: string, chart: ChartSaid, ...place: readonly string[]): string {
  if (chart.kind === 'gauge' || chart.kind === 'thermometer') {
    return gaugeMarkup(name, chart, ...place);
  }
  const grid = tag(
    'ChartMajorGridLines',
    {},
    said('Enabled', 'True'),
    tag('Style', {}, tag('Border', {}, said('Color', '#e3e6ea'))),
  );
  return tag(
    'Chart',
    { Name: name },
    categories(pen, name, chart),
    seriesMembers(pen, name, chart),
    chartData(chart),
    tag(
      'ChartAreas',
      {},
      tag(
        'ChartArea',
        { Name: 'Default' },
        tag(
          'ChartCategoryAxes',
          {},
          axis(
            chart.categoryTitle,
            '',
            tag('ChartMajorGridLines', {}, said('Enabled', 'False')),
            chart.kind === 'time' && said('Scalar', 'true'),
          ),
        ),
        tag(
          'ChartValueAxes',
          {},
          axis(
            chart.valueTitle,
            chart.format,
            grid,
            !!chart.min && said('Minimum', chart.min),
            !!chart.max && said('Maximum', chart.max),
          ),
        ),
        tag('Style', {}),
      ),
    ),
    legends(chart.legend),
    !!chart.title && titles(chart.title),
    chart.palette.length > 0 && said('Palette', 'Custom'),
    chart.palette.length > 0 && palette(chart.palette),
    !!chart.data && said('DataSetName', chart.data),
    ...place,
    tag('Style', {}, said('FontFamily', 'Arial')),
  );
}
export const ranges = (chart: Pick<ChartSaid, 'ranges'>): string =>
  tag(
    'ScaleRanges',
    {},
    ...chart.ranges.map((one, at) =>
      tag(
        'ScaleRange',
        { Name: `Range${at + 1}` },
        tag('Style', {}, said('BackgroundColor', one.colour ?? '#cfd4db')),
        tag('StartValue', {}, said('Value', String(one.from))),
        tag('EndValue', {}, said('Value', String(one.to))),
      ),
    ),
  );
export const label = (title: string): string =>
  tag(
    'GaugeLabels',
    {},
    tag(
      'GaugeLabel',
      { Name: 'Title' },
      tag('Style', {}, said('FontWeight', 'Bold'), said('TextAlign', 'Center')),
      said('Top', '2'),
      said('Left', '2'),
      said('Height', '10'),
      said('Width', '96'),
      said('Text', title),
    ),
  );
function gaugeMarkup(name: string, chart: ChartSaid, ...place: readonly string[]): string {
  const radial = chart.kind === 'gauge';
  const [own] = chart.series;
  const scale = tag(
    radial ? 'RadialScale' : 'LinearScale',
    { Name: 'Scale' },
    tag(
      'GaugePointers',
      {},
      tag(
        radial ? 'RadialPointer' : 'LinearPointer',
        { Name: 'Pointer' },
        said('Type', radial ? 'Needle' : 'Thermometer'),
        tag('Style', {}, !!own?.colour && said('BackgroundColor', own.colour)),
        tag('GaugeInputValue', {}, said('Value', own?.values.value ?? '')),
      ),
    ),
    chart.ranges.length > 0 && ranges(chart),
    tag('Style', {}),
    tag('MinimumValue', {}, said('Value', chart.min || '0')),
    tag('MaximumValue', {}, said('Value', chart.max || '100')),
    tag('ScaleLabels', {}, tag('Style', {}, said('FontSize', '8pt'), !!chart.format && said('Format', chart.format))),
  );
  return tag(
    'GaugePanel',
    { Name: name },
    tag(
      radial ? 'RadialGauges' : 'LinearGauges',
      {},
      tag(radial ? 'RadialGauge' : 'LinearGauge', { Name: 'Gauge' }, tag('GaugeScales', {}, scale), tag('Style', {})),
    ),
    !!chart.title && label(chart.title),
    !!chart.data && said('DataSetName', chart.data),
    ...place,
    tag('Style', {}, said('FontFamily', 'Arial')),
  );
}

/* ---- tables ---------------------------------------------------------------------------------------------------------- */

/* the cells of a column: what stands in its header, in the row of the group, in each row and in the total */
export interface ColumnCells {
  readonly header?: string;
  readonly group?: string;
  readonly detail?: string;
  readonly total?: string;
  readonly width: number;
}
const ALIGN = { left: 'Left', center: 'Center', right: 'Right' } as const;
const ink = (...more: readonly string[]): string[] => [said('FontSize', '9pt'), ...more];
/** The cells of a new column of a table. */
export function cellsFor(
  pen: Pen,
  column: ColumnSaid,
  group: string | undefined,
): Required<Omit<ColumnCells, 'width'>> {
  const align = column.align ? { align: ALIGN[column.align] } : {};
  const format = column.format ? [said('Format', column.format)] : [];
  const cell = (like: string, text: string, run: readonly string[], ...box: readonly string[]): string =>
    textbox(pen.name(like), text, { run: ink(...run), ...align, box });
  return {
    header: cell(
      'Header',
      column.header,
      [said('FontWeight', 'Bold'), said('Color', '#1c2430')],
      line('BottomBorder', '1pt', '#1c2430'),
    ),
    group: cell('Group', group ?? '', [said('FontWeight', 'Bold')], said('BackgroundColor', '#f0f2f5')),
    detail: cell('Cell', column.value, format, line('BottomBorder', '0.25pt', '#d5d9df')),
    total: cell(
      'Total',
      column.total ?? '',
      [said('FontWeight', 'Bold'), ...format],
      line('TopBorder', '1pt', '#1c2430'),
    ),
  };
}
export interface TableRows {
  readonly header: boolean;
  readonly groupRow: boolean;
  readonly detail: boolean;
  readonly total: boolean;
  readonly by: string;
  readonly heights: Readonly<Record<'header' | 'group' | 'detail' | 'total', number>>;
}
/** The body and the two hierarchies of a table that is made of columns. */
export function tableParts(pen: Pen, name: string, columns: readonly ColumnCells[], rows: TableRows): string[] {
  const cell = (contents: string | undefined, over = 1): string =>
    contents === undefined
      ? tag('TablixCell', {})
      : tag('TablixCell', {}, tag('CellContents', {}, contents, over > 1 && said('ColSpan', String(over))));
  const row = (of: 'header' | 'group' | 'detail' | 'total'): string =>
    tag(
      'TablixRow',
      {},
      said('Height', pen.length(rows.heights[of])),
      tag(
        'TablixCells',
        {},
        ...columns.map((one, at) =>
          of === 'group' ? cell(at ? undefined : one.group, columns.length) : cell(one[of]),
        ),
      ),
    );
  const own = (like: string, by: string, ...inner: readonly string[]): string =>
    tag('TablixMember', {}, by ? group(pen.name(like), by) : tag('Group', { Name: pen.name(like) }), ...inner);
  const once = tag('TablixMember', {}, said('KeepWithGroup', 'After'));
  const details = own(`${name}_Details`, '');
  const grouped = rows.by
    ? rows.detail
      ? own(`${name}_Group`, rows.by, tag('TablixMembers', {}, rows.groupRow && once, details))
      : own(`${name}_Group`, rows.by)
    : details;
  return [
    tag(
      'TablixBody',
      {},
      tag('TablixColumns', {}, ...columns.map(one => tag('TablixColumn', {}, said('Width', pen.length(one.width))))),
      tag(
        'TablixRows',
        {},
        rows.header && row('header'),
        rows.groupRow && rows.detail && row('group'),
        row('detail'),
        rows.total && row('total'),
      ),
    ),
    tag('TablixColumnHierarchy', {}, tag('TablixMembers', {}, ...columns.map(() => tag('TablixMember', {})))),
    tag(
      'TablixRowHierarchy',
      {},
      tag(
        'TablixMembers',
        {},
        rows.header && tag('TablixMember', {}, said('KeepWithGroup', 'After'), said('RepeatOnNewPage', 'true')),
        grouped,
        rows.total && tag('TablixMember', {}, said('KeepWithGroup', 'Before')),
      ),
    ),
  ];
}
/** A table with its columns, its groups and its totals, as it is written in the file. */
export function tableMarkup(pen: Pen, name: string, table: TableSaid, ...place: readonly string[]): string {
  const columns = table.columns.map((one, at) => ({
    ...cellsFor(pen, one, at ? undefined : table.group),
    width: one.width,
  }));
  return tag(
    'Tablix',
    { Name: name },
    ...tableParts(pen, name, columns, {
      header: table.columns.some(one => one.header),
      groupRow: !!table.group,
      detail: !table.summary,
      total: table.columns.some(one => one.total),
      by: table.group,
      heights: { header: 18, group: 18, detail: 18, total: 18 },
    }),
    !!table.data && said('DataSetName', table.data),
    ...place,
    tag('Style', {}),
  );
}
