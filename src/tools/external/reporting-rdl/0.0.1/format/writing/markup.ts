/* The elements of a report definition as they are written new: a text, a chart, a gauge, a table and the shapes, each
   as Report Builder writes it. Lengths are written in the unit of the file. */
import {
  type ChartKind,
  type ChartSaid,
  type LegendPlace,
  type SeriesSaid,
  said,
  tag,
} from '../../../../../libraries/library-report/0.0.1/public';
import { isExpression } from '../expression';
import { TYPES, elementOf } from '../charts';
import { perhaps } from '../../../../../../core/platform/present';
import { membersIn } from '../../../../../../core/platform/fields';

/* a name nobody has yet, and a length in the unit of the file */
export interface Pen {
  readonly name: (like: string) => string;
  readonly length: (points: number) => string;
}
export const line = (side: string, width: string, colour: string): string =>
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
export const group = (name: string, by: string): string =>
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
  membersIn(one.values)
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
export const axis = (title: string, format: string, ...more: ReadonlyArray<string | false>): string =>
  tag(
    'ChartAxis',
    { Name: 'Primary' },
    tag('Style', {}, ...SMALL, !!format && said('Format', format)),
    tag('ChartAxisTitle', {}, said('Caption', title), tag('Style', {}, ...SMALL)),
    ...more,
    tag('ChartMajorTickMarks', {}, said('Enabled', 'False')),
  );
