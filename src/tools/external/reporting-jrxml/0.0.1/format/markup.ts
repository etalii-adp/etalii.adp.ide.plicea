/* The markup of what is new on a report: a text, a shape, a picture, a chart and a table, in the form its report is
   written in (dialect.ts). */
import {
  cdataOf,
  colourOf,
  PALETTE,
  tag,
  type Box,
  type ChartSaid,
  type ColumnSaid,
  type TableSaid,
} from '../../../../libraries/library-report/0.0.1/public';
import { typeFor } from './charts';
import { MAIN } from './data';
import { CHART_ELEMENTS, dataForm, PLOTS, type DataForm, type Form } from './dialect';
import { isExpression, javaIn, written } from './expression';
import { newUuid } from '../disk/values';

export const COMPONENTS = 'http://jasperreports.sourceforge.net/jasperreports/components';
/** An element that holds an expression of Java. */
export const java = (name: string, text: string): string => tag(name, {}, cdataOf(text));
const whole = (value: number, least = 0): number => Math.max(least, Math.round(value));
type Attributes = Readonly<Record<string, string | number | undefined>>;
/** Where an item lies, as its attributes say it, with an id of its own. */
export const placed = (box: Box, more: Attributes = {}): Attributes => ({
  x: whole(box.x),
  y: whole(box.y),
  width: whole(box.width, 1),
  height: whole(box.height, 1),
  uuid: newUuid(),
  ...more,
});
/* what is new goes on below what grows above it */
export const floats = { positionType: 'Float' } as const;

export interface TextLook {
  readonly size?: number;
  readonly bold?: boolean;
  readonly align?: string;
  readonly valign?: string;
  readonly colour?: string;
  readonly pattern?: string;
}
const SIDES: Readonly<Record<string, string>> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  top: 'Top',
  middle: 'Middle',
  bottom: 'Bottom',
};
/** A look as the report writes it. */
export const sideOf = (said: string): string => SIDES[said.toLowerCase()] ?? said;
/** A text: words as they are, or a field that says what an expression comes to. */
export function textMarkup(form: Form, words: string, place: Attributes, look: TextLook = {}): string {
  const worked = isExpression(words);
  const [align, valign] = [look.align && sideOf(look.align), look.valign && sideOf(look.valign)];
  const pattern = worked ? look.pattern || undefined : undefined;
  const field: Attributes = worked ? { textAdjust: 'StretchHeight', pattern } : {};
  const said = worked ? cdataOf(javaIn(words)) : cdataOf(words);
  if (form === 7) {
    return tag(
      'element',
      {
        kind: worked ? 'textField' : 'staticText',
        ...place,
        fontSize: look.size,
        ...field,
        ...(worked ? { blankWhenNull: 'true' } : {}),
        bold: look.bold ? 'true' : undefined,
        hTextAlign: align,
        vTextAlign: valign,
        forecolor: look.colour,
      },
      tag(worked ? 'expression' : 'text', {}, said),
    );
  }
  const font = { size: look.size, isBold: look.bold ? 'true' : undefined };
  return tag(
    worked ? 'textField' : 'staticText',
    { ...field, ...(worked ? { isBlankWhenNull: 'true' } : {}) },
    tag('reportElement', { ...place, forecolor: look.colour }),
    !!(align || valign || look.size || look.bold) &&
      tag(
        'textElement',
        { textAlignment: align, verticalAlignment: valign },
        !!(look.size || look.bold) && tag('font', font),
      ),
    tag(worked ? 'textFieldExpression' : 'text', {}, said),
  );
}
/** A rectangle, an ellipse or a line. */
export function shapeMarkup(form: Form, kind: 'rectangle' | 'ellipse' | 'line', place: Attributes): string {
  const pen = tag('pen', { lineWidth: '1.0', lineColor: '#8A919E' });
  const own = kind === 'line' ? place : { ...place, mode: 'Transparent' };
  return form === 7
    ? tag('element', { kind, ...own }, pen)
    : tag(kind, {}, tag('reportElement', own), tag('graphicElement', {}, pen));
}
/* a constant of Java holds so many bytes at the most: a longer text is put together while the report runs */
const MOST = 60_000;
/** A text of Java, or a long one put together of several. */
export function joined(parts: readonly string[]): string {
  return parts.length === 1 ? (parts[0] ?? '""') : `String.join("",\n${parts.map(one => `  ${one}`).join(',\n')}\n)`;
}
/** The expression of a picture: an address or an expression as it is said, or the bytes of one kept in the report. */
export function pictureJava(source: string): string {
  const data = /^data:image\/([\w.+-]+);base64,(.*)$/s.exec(source);
  if (!data) {
    return written(source);
  }
  const [, type = '', bytes = ''] = data;
  if (!/^(?:png|jpeg|gif|bmp|x-png|webp|svg\+xml)$/.test(type)) {
    throw new Error('A JasperReports report keeps pictures of the types PNG, JPEG, GIF, BMP and SVG.');
  }
  const parts: string[] = [];
  for (let at = 0; at < bytes.length; at += MOST) {
    parts.push(`"${bytes.slice(at, at + MOST)}"`);
  }
  return `new java.io.ByteArrayInputStream(java.util.Base64.getDecoder().decode(${joined(parts)}))`;
}
/** A picture, kept in the report itself. */
export function imageMarkup(form: Form, source: string, place: Attributes): string {
  const own = { scaleImage: 'RetainShape', onErrorType: 'Blank' };
  return form === 7
    ? tag('element', { kind: 'image', ...place, ...own }, java('expression', pictureJava(source)))
    : tag('image', own, tag('reportElement', place), java('imageExpression', pictureJava(source)));
}

/* ---- charts ------------------------------------------------------------------------------------------------------------ */

/** The expressions of a series, by the element each stands in, in the order the schema has them. */
export function seriesJava(form: DataForm, chart: ChartSaid, at: number): Array<[name: string, java: string]> {
  const one = chart.series[at];
  const name = chart.group || one?.name || `Series ${at + 1}`;
  const category = written(chart.category);
  return [
    ...(form.name ? [[form.name, written(name)] as [string, string]] : []),
    ...(form.category ? [[form.category, category] as [string, string]] : []),
    /* a task of a plan is its own part */
    ...(form.seven === 'gantt' ? [['subtaskExpression', category] as [string, string]] : []),
    ...Object.entries(form.values).map(([slot, element]): [string, string] => [
      element,
      written(one?.values[slot as keyof typeof one.values] ?? '', true),
    ]),
  ];
}
export const seriesMarkup = (form: Form, data: DataForm, chart: ChartSaid, at: number): string =>
  tag(form === 7 ? 'series' : data.series, {}, ...seriesJava(data, chart, at).map(([name, text]) => java(name, text)));
const runMarkup = (data: string): string | false =>
  data && data !== MAIN && tag('datasetRun', { subDataset: data, uuid: newUuid() });
/** The data of a chart: the data set it runs and its series. */
export function dataMarkup(form: Form, type: string, chart: ChartSaid, period = 'Day'): string {
  const data = dataForm(type, form);
  const inside = data.series
    ? chart.series.map((_, at) => seriesMarkup(form, data, chart, at))
    : seriesJava(data, chart, 0).map(([name, text]) => java(name, text));
  if (data.seven === 'highLow') {
    /* JasperReports fails on prices without a volume, which no chart here shows */
    inside.push(java('volumeExpression', '0'));
  }
  const timed = data.seven === 'timeSeries' ? { timePeriod: period } : {};
  const run = runMarkup(chart.data);
  return form === 7
    ? tag('dataset', { kind: data.seven, ...timed }, run, ...inside)
    : tag(data.six, timed, run && tag('dataset', {}, run), ...inside);
}
/** The colours of the series: Plicea's own where the chart has none, so that the real report has the ones shown here. */
export const coloursOf = (chart: ChartSaid): string[] => {
  const own = chart.palette.length ? chart.palette : PALETTE.slice(0, 8);
  const all = own.map(one => colourOf(one) ?? one);
  chart.series.forEach((one, at) => {
    if (one.colour) {
      all[at] = one.colour;
    }
  });
  return all.map(hexOf);
};
const NAMED: Readonly<Record<string, string>> = {
  black: '#000000',
  white: '#FFFFFF',
  red: '#FF0000',
  green: '#008000',
  blue: '#0000FF',
  yellow: '#FFFF00',
  orange: '#FFA500',
  gray: '#808080',
  grey: '#808080',
  silver: '#C0C0C0',
  navy: '#000080',
  teal: '#008080',
  maroon: '#800000',
  purple: '#800080',
  pink: '#FFC0CB',
  cyan: '#00FFFF',
  magenta: '#FF00FF',
  brown: '#A52A2A',
  lightgray: '#D3D3D3',
  darkgray: '#A9A9A9',
};
/** A colour as JasperReports reads it everywhere: six digits. */
export function hexOf(said: string): string {
  const text = said.trim();
  if (/^#[0-9a-f]{3}$/i.test(text)) {
    return text.replace(/[0-9a-f]/gi, one => one + one).toUpperCase();
  }
  return /^#[0-9a-f]{6}/i.test(text) ? text.slice(0, 7).toUpperCase() : (NAMED[text.toLowerCase()] ?? text);
}
export const seriesColours = (form: Form, chart: ChartSaid): string[] =>
  coloursOf(chart).map((color, at) => tag('seriesColor', { [form === 7 ? 'order' : 'seriesOrder']: at, color }));
/** The parts of a meter, or how low and how high a thermometer goes, in their colours. */
export function rangesMarkup(form: Form, chart: ChartSaid): string[] {
  const rangeOf = (from: number, to: number): string =>
    tag('dataRange', {}, java('lowExpression', String(from)), java('highExpression', String(to)));
  if (chart.kind === 'thermometer') {
    if (chart.ranges.length > 3) {
      throw new Error('A linear gauge of JasperReports has three ranges at the most: low, medium and high.');
    }
    return chart.ranges.map(({ from, to }, at) => {
      const name = ['lowRange', 'mediumRange', 'highRange'][at] ?? 'highRange';
      const inner = [java('lowExpression', String(from)), java('highExpression', String(to))];
      return form === 7 ? tag(name, {}, ...inner) : tag(name, {}, tag('dataRange', {}, ...inner));
    });
  }
  return chart.ranges.map(({ from, to, colour, label }, at) => {
    const own = hexOf(colour ?? ['#008A17', '#F2A600', '#D92D20'][at % 3] ?? '');
    const said = { label: label ?? `${from} to ${to}` };
    return form === 7
      ? tag('interval', { ...said, backgroundColor: own, alpha: '1.0' }, rangeOf(from, to))
      : tag('meterInterval', { ...said, color: own, alpha: '1.0' }, rangeOf(from, to));
  });
}
/** The plot of a chart with what every one of its type has; its titles and its scale are set by their paths (write.ts). */
export function plotMarkup(form: Form, type: string, chart: ChartSaid): string {
  const [, orientation] = typeFor(chart.kind);
  const colours = seriesColours(form, chart);
  const dial = type === 'meter' || type === 'thermometer';
  const value = tag('valueDisplay', {
    color: '#1C2430',
    mask: chart.format || '#,##0.###',
  });
  const range = tag(
    'dataRange',
    {},
    java('lowExpression', written(chart.min || '0', true)),
    java('highExpression', written(chart.max || '100', true)),
  );
  const own: Attributes =
    type === 'meter'
      ? {
          shape: 'dial',
          angle: form === 7 ? undefined : 180,
          meterAngle: form === 7 ? 180 : undefined,
          tickInterval: '20.0',
          meterColor: '#E6E9EE',
          needleColor: '#1C2430',
          tickColor: '#6B7280',
        }
      : type === 'thermometer'
        ? {
            valueLocation: 'bulb',
            mercuryColor: hexOf(chart.series[0]?.colour ?? chart.palette[0] ?? PALETTE[0] ?? ''),
          }
        : type === 'scatter'
          ? /* else JasperReports ties the points together */ { [form === 7 ? 'showLines' : 'isShowLines']: 'false' }
          : {};
  if (form === 7) {
    return tag('plot', { ...own, orientation }, ...(dial ? [value, range, ...rangesMarkup(form, chart)] : colours));
  }
  return tag(
    PLOTS[type] ?? 'barPlot',
    own,
    dial ? tag('plot', {}) : tag('plot', { orientation }, ...colours),
    ...(dial ? [value, range, ...rangesMarkup(form, chart)] : []),
  );
}
const LEGENDS: Readonly<Record<string, string>> = { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' };
/** Where a legend stands, as the report says it. */
export const legendOf = (chart: ChartSaid): string => LEGENDS[chart.legend] ?? 'Bottom';
/** The radar of a report, which is a component of its own. */
export function radarMarkup(form: Form, chart: ChartSaid): string {
  const shown = { [form === 7 ? 'showLegend' : 'isShowLegend']: String(chart.legend !== 'none') };
  const series = chart.series.map((_, at) => seriesMarkup(form, dataForm('radar'), chart, at));
  const run = runMarkup(chart.data);
  const late = chart.data && chart.data !== MAIN ? {} : { evaluationTime: 'Report' };
  const title = chart.title && java('titleExpression', written(chart.title));
  if (form === 7) {
    return tag(
      'component',
      { kind: 'spiderChart', ...late },
      tag('chartSettings', { ...shown, legendPosition: legendOf(chart) }, title),
      tag('dataset', {}, run, ...series),
      tag('plot', {}),
    );
  }
  return tag(
    'jr:spiderChart',
    { 'xmlns:jr': COMPONENTS, ...late },
    tag(
      'jr:chartSettings',
      shown,
      title && tag('chartTitle', {}, title),
      tag('chartLegend', { position: legendOf(chart) }),
    ),
    tag('jr:spiderDataset', {}, run && tag('dataset', {}, run), ...series),
    /* it has colours of its own, which a report does not set */
    tag('jr:spiderPlot', {}),
  );
}
/** A chart, without its titles and its scale, which are set by their paths (write.ts). */
export function chartMarkup(form: Form, chart: ChartSaid, place: Attributes, period?: string): string {
  const [type] = typeFor(chart.kind);
  if (type === 'radar') {
    return form === 7
      ? tag('element', { kind: 'component', ...place }, radarMarkup(form, chart))
      : tag('componentElement', {}, tag('reportElement', place), radarMarkup(form, chart));
  }
  const late = chart.data && chart.data !== MAIN ? {} : { evaluationTime: 'Report' };
  if (form === 7) {
    return tag(
      'element',
      { kind: 'chart', chartType: type, ...place, ...late },
      dataMarkup(form, type, chart, period),
      plotMarkup(form, type, chart),
    );
  }
  const name = Object.entries(CHART_ELEMENTS).find(([, one]) => one === type)?.[0] ?? 'barChart';
  return tag(
    name,
    {},
    tag(
      'chart',
      late,
      tag('reportElement', place),
      tag('chartTitle', {}),
      tag('chartSubtitle', {}),
      tag('chartLegend', {}),
    ),
    dataMarkup(form, type, chart, period),
    plotMarkup(form, type, chart),
  );
}

/* ---- tables -------------------------------------------------------------------------------------------------------------- */

const LINE = '#D5DAE1';
const HEIGHT = 20;
/** A cell of a table with a text in it. */
export function cellMarkup(
  form: Form,
  part: string,
  words: string,
  width: number,
  look: TextLook & { readonly above?: boolean },
  height = HEIGHT,
): string {
  const prefix = form === 7 ? '' : 'jr:';
  const pen = tag(look.above ? 'topPen' : 'bottomPen', { lineWidth: '0.5', lineColor: LINE });
  const pad = Math.min(4, Math.floor(width / 8));
  return tag(
    `${prefix}${part}`,
    { height, ...(form === 7 ? {} : { rowSpan: 1 }) },
    tag('box', {}, pen),
    words &&
      textMarkup(form, words, placed({ x: pad, y: 0, width: width - 2 * pad, height }), { valign: 'middle', ...look }),
  );
}
export const columnMarkup = (form: Form, width: number, ...cells: ReadonlyArray<string | false | undefined>): string =>
  form === 7
    ? tag('column', { kind: 'single', width: whole(width, 1), uuid: newUuid() }, ...cells)
    : tag('jr:column', { width: whole(width, 1), uuid: newUuid() }, ...cells);
export const groupCell = (form: Form, group: string, cell: string): string =>
  tag(form === 7 ? 'groupHeader' : 'jr:groupHeader', { groupName: group }, cell);
/** The cells a column of a new table has. */
export function cellsFor(
  form: Form,
  column: ColumnSaid,
  has: { readonly header: boolean; readonly total: boolean },
): { header?: string; detail: string; total?: string } {
  const side = column.align ? { align: column.align } : {};
  const width = whole(column.width, 1);
  const format = column.format ? { pattern: column.format } : {};
  return {
    ...(has.header ? { header: cellMarkup(form, 'columnHeader', column.header, width, { bold: true, ...side }) } : {}),
    detail: cellMarkup(form, 'detailCell', column.value, width, { ...side, ...format }),
    ...(has.total
      ? {
          total: cellMarkup(form, 'columnFooter', column.total ?? '', width, {
            bold: true,
            above: true,
            ...side,
            ...format,
          }),
        }
      : {}),
  };
}
/** A table as JasperReports has one: a component with a band of cells for its header, its groups, its rows and its totals. */
export function tableMarkup(form: Form, table: TableSaid, place: Attributes, group: string): string {
  const has = {
    header: table.columns.some(one => one.header),
    total: table.columns.some(one => one.total),
  };
  const columns = table.columns.map((one, at) => {
    const cells = cellsFor(form, one, has);
    return columnMarkup(
      form,
      one.width,
      ...(group
        ? [groupCell(form, group, cellMarkup(form, 'cell', at ? '' : table.group, one.width, { bold: true }))]
        : []),
      cells.header,
      cells.total,
      cells.detail,
    );
  });
  const run = tag('datasetRun', { subDataset: table.data, uuid: newUuid() });
  return form === 7
    ? tag(
        'element',
        { kind: 'component', ...place },
        tag('component', { kind: 'table', whenNoDataType: 'AllSectionsNoDetail' }, run, ...columns),
      )
    : tag(
        'componentElement',
        {},
        tag('reportElement', place),
        tag('jr:table', { 'xmlns:jr': COMPONENTS, whenNoDataType: 'AllSectionsNoDetail' }, run, ...columns),
      );
}
