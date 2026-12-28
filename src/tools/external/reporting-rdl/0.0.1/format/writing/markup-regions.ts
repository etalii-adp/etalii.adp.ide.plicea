/* The RDL of a whole chart, a gauge and a table. */
import {
  type Pen,
  axis,
  categories,
  chartData,
  group,
  legends,
  line,
  palette,
  seriesMembers,
  textbox,
  titles,
} from './markup';
import {
  type ChartSaid,
  type ColumnSaid,
  type TableSaid,
  said,
  tag,
} from '../../../../../libraries/library-report/0.0.1/public';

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
