/* What a new chart or table of a report starts with, and what a chart becomes when its kind changes: chosen from the
   fields of the data, so that it shows something at once. The designer, the agent and a new report use the same. */
import { perhaps, nonEmpty } from '../../../../../core/platform/present';
import { kindSaid, type ChartKind, type Slot } from '../chart/kinds';
import type { Field, Sheet } from './data';
import { columnFor, titled, type Edited, type NewItem, type ReportFormat } from './format';
import type { Box, ChartSaid, DataSet, Item, Report, SeriesSaid, TableSaid } from './report';

/* the data a report without any is given, so that a first chart shows something: a person puts their own in its place */
export const EXAMPLE_DATA = 'Example';
export const EXAMPLE: Sheet = {
  fields: [
    { name: 'Month', type: 'text' },
    { name: 'Start', type: 'date' },
    { name: 'Amount', type: 'number' },
    { name: 'Target', type: 'number' },
  ],
  rows: [
    ['January', '2026-01-01', '120', '125'],
    ['February', '2026-02-01', '135', '130'],
    ['March', '2026-03-01', '162', '140'],
    ['April', '2026-04-01', '149', '150'],
    ['May', '2026-05-01', '178', '160'],
    ['June', '2026-06-01', '191', '170'],
  ],
};
/** The data set of a report something is about: the one that is named, or the first with fields. */
export const dataOf = (report: Report, name = ''): DataSet | undefined =>
  report.data.find(one => one.name === name) ?? (name ? undefined : report.data.find(one => one.fields.length));

/** The section something is put on where no place is said: the highest there is. */
export const mainSectionOf = (report: Report): string =>
  [...report.sections].filter(one => !one.offered).sort((a, b) => b.height - a.height)[0]?.key ??
  report.sections[0]?.key ??
  '';

const PLAIN: ChartSaid = {
  kind: 'column',
  data: '',
  title: '',
  category: '',
  group: '',
  series: [],
  legend: 'none',
  categoryTitle: '',
  valueTitle: '',
  min: '',
  max: '',
  format: '',
  labels: false,
  palette: [],
  ranges: [],
};
/* the prices of a share are those of a day */
const ofDays = (kind: ChartKind): boolean => kind === 'stock' || kind === 'candlestick';
const IDS = /(?:^id|id)$/i;
/** A new chart of a kind, of the fields of a data set it can show. */
export function newChart(format: ReportFormat, data: DataSet | undefined, kind: ChartKind): ChartSaid {
  const fields = data?.fields ?? [];
  const { slots, form, label } = kindSaid(kind);
  const takes = format.takes(kind);
  const numbers = fields.filter(one => one.type === 'number' && !IDS.test(one.name));
  const dates = fields.filter(one => one.type === 'date');
  /* where a format does not gather rows, a field that says something else on each row comes before one that repeats */
  const named = fields.filter(one => one.type === 'text');
  const names = ofDays(kind) ? [...dates, ...named] : [...named, ...dates];
  const across = (format.gathers ? undefined : names.find(one => isOnce(data, one))) ?? names[0] ?? fields[0];
  const plane = form === 'plane';
  const [first] = plane && kind === 'time' ? dates : numbers;
  const measured = (field: Field | undefined, measure: string): string =>
    !field
      ? ''
      : measure && (format.gathers || form === 'dial') && format.measures.some(one => one.id === measure)
        ? format.expressions.measured(field.name, measure)
        : format.expressions.field(field.name);
  /* the field each value is of: x and value differ where there are two; a range goes over what there is */
  const field = (slot: Slot): string => {
    if (slot === 'x') {
      return measured(first ?? dates[0] ?? numbers[0], kind === 'time' ? '' : 'Sum');
    }
    if (slot === 'start' || slot === 'end') {
      const own = dates.length ? dates : numbers;
      return measured(slot === 'start' ? own[0] : own.at(-1), slot === 'start' ? 'Min' : 'Max');
    }
    const at = plane && kind !== 'time' ? { value: 1, size: 2 }[slot as 'value' | 'size'] : 0;
    const one = numbers[at] ?? numbers.at(-1);
    return measured(one, perhaps({ low: 'Min', high: 'Max', open: 'First', close: 'Last' }[slot as 'low']) ?? 'Sum');
  };
  const value = numbers[plane && kind !== 'time' ? 1 : 0] ?? numbers[0];
  const series: SeriesSaid = {
    name: titled(value?.name ?? 'Value'),
    values: Object.fromEntries(slots.map(slot => [slot, field(slot)])),
  };
  const parts = form === 'parts';
  return {
    ...PLAIN,
    kind,
    data: data?.name ?? '',
    title: value
      ? `${titled(value.name)}${across && form !== 'dial' ? ` by ${titled(across.name).toLowerCase()}` : ''}`
      : label,
    category: takes.category && across ? format.expressions.field((plane && first ? first : across).name) : '',
    series: [series],
    legend: parts && !['treemap', 'funnel', 'pyramid'].includes(kind) ? 'right' : 'none',
    ...(form === 'dial' ? { min: '0', max: String(roundUp(data, value)) } : {}),
  };
}
/* whether every row there is of a field says something else */
function isOnce(data: DataSet | undefined, field: Field): boolean {
  const at = data?.fields.findIndex(one => one.name === field.name) ?? -1;
  const said = (data?.sheet?.rows ?? []).map(row => row[at]);
  return new Set(said).size === said.length;
}
/* a round number above all there is of a field, for the end of a dial */
function roundUp(data: DataSet | undefined, field: Field | undefined): number {
  const at = data?.fields.findIndex(one => one.name === field?.name) ?? -1;
  const sum = (data?.sheet?.rows ?? []).reduce((all, row) => all + (Number(row[at]) || 0), 0);
  if (sum <= 0) {
    return 100;
  }
  const step = 10 ** Math.floor(Math.log10(sum));
  return Math.ceil(sum / step) * step;
}
/** What changes of a chart that becomes another kind: each series keeps the values it had, and gets those it lacks. */
export function asKind(format: ReportFormat, report: Report, chart: ChartSaid, kind: ChartKind): Partial<ChartSaid> {
  const fresh = newChart(format, dataOf(report, chart.data), kind);
  const { slots, form } = kindSaid(kind);
  const takes = format.takes(kind);
  const own = chart.series.length ? chart.series : fresh.series;
  const fields = dataOf(report, chart.data)?.fields ?? [];
  const typeOf = (said: string): string | undefined => {
    const split = format.expressions.split(said);
    return split && fields.find(one => one.name === split.field)?.type;
  };
  /* a value of a chart before as one of this kind: none where its field is of another type than the slot takes, and over
     all rows on a dial only, where the format does not gather them itself */
  const kept = (slot: Slot, said: string | undefined): string | undefined => {
    const isMoment = slot === 'start' || slot === 'end' || (slot === 'x' && kind === 'time');
    const type = typeOf(said ?? '');
    if (!said || (type && (type === 'date') !== isMoment)) {
      return undefined;
    }
    const split = format.gathers ? undefined : format.expressions.split(said);
    return !split || Boolean(split.measure) === (form === 'dial')
      ? said
      : form === 'dial'
        ? format.expressions.measured(split.field, 'Sum')
        : format.expressions.field(split.field);
  };
  const series = (takes.several ? own : own.slice(0, 1)).map(({ kind: _, ...one }): SeriesSaid => ({
    ...one,
    values: Object.fromEntries(
      slots.map(slot => [
        slot,
        nonEmpty(kept(slot, one.values[slot])) ??
          nonEmpty(
            slot === 'value'
              ? Object.values(one.values)
                  .map(said => kept(slot, said))
                  .find(Boolean)
              : undefined,
          ) ??
          nonEmpty(fresh.series[0]?.values[slot]) ??
          '',
      ]),
    ),
  }));
  /* prices are by date, and a task has a name */
  const isDate = typeOf(chart.category) === 'date';
  const isKept =
    Boolean(chart.category) && (ofDays(kind) ? isDate || !typeOf(chart.category) : !(kind === 'gantt' && isDate));
  return {
    kind,
    series,
    ...(takes.category ? (isKept ? {} : { category: fresh.category }) : { category: '' }),
    ...(takes.group ? {} : { group: '' }),
    ...(form === 'dial'
      ? chart.max
        ? {}
        : { min: chart.min || '0', max: fresh.max }
      : /* the ends of a dial are those of a total, and the scale of a plan is of dates */
        (kindSaid(chart.kind).form === 'dial' || kind === 'gantt') && (chart.min || chart.max)
        ? { min: '', max: '' }
        : {}),
  };
}
/** A new table of the fields of a data set, as wide as it is given. */
export function newTable(format: ReportFormat, data: DataSet | undefined, width: number): TableSaid {
  const fields = (data?.fields ?? []).slice(0, 6);
  const each = Math.min(width / Math.max(1, fields.length), 110);
  return {
    data: data?.name ?? '',
    group: '',
    summary: false,
    columns: fields.length
      ? fields.map(field => columnFor(format, field, each))
      : [{ header: 'Column', value: format.expressions.text(''), width: each }],
  };
}
/* how large something new is, in points */
const SIZES: Readonly<Record<NewItem['kind'], readonly [number, number]>> = {
  text: [160, 20],
  chart: [260, 180],
  table: [400, 54],
  image: [120, 90],
  line: [200, 0],
  box: [160, 90],
  ellipse: [120, 90],
};
/** What the Toolbox and the agent add: the kinds of chart, each by its name after "chart:", and the other items. */
export type NewKind = `chart:${ChartKind}` | Exclude<NewItem['kind'], 'chart' | 'image'>;
/** Adds something new to a section of a report at a place, or below what is there; a report without data gets an example. */
export function composed(
  format: ReportFormat,
  text: string,
  section: string,
  what: NewKind | { readonly source: string },
  at?: Partial<Box>,
): Edited {
  let now = text;
  let report = format.read(now);
  const isChart = typeof what === 'string' && what.startsWith('chart:');
  if ((isChart || what === 'table') && !dataOf(report)) {
    now = format.write.rows(now, EXAMPLE_DATA, EXAMPLE);
    report = format.read(now);
  }
  const data = dataOf(report);
  const wide = report.page.width - report.page.left - report.page.right;
  const kind = typeof what === 'object' ? 'image' : isChart ? 'chart' : (what as NewItem['kind']);
  const [width, height] = SIZES[kind];
  const size = { width: Math.min(at?.width ?? width, Math.max(wide, 20)), height: at?.height ?? height };
  const below = [...report.items.values()]
    .filter(one => one.section === section && !one.within)
    .reduce((most, one) => Math.max(most, one.box.y + one.box.height + 12), 0);
  const box: Box = {
    ...size,
    x: Math.max(0, Math.min(at?.x ?? 0, wide - size.width)),
    y: Math.max(0, at?.y ?? below),
  };
  const item: NewItem =
    typeof what === 'object'
      ? { kind: 'image', source: what.source }
      : isChart
        ? { kind: 'chart', chart: newChart(format, data, what.slice('chart:'.length) as ChartKind) }
        : what === 'table'
          ? { kind: 'table', table: newTable(format, data, box.width) }
          : what === 'text'
            ? { kind: 'text', text: format.expressions.text('Text') }
            : { kind: what as 'line' | 'box' | 'ellipse' };
  return format.write.add(now, section, item, box);
}

/* ---- lining up ----------------------------------------------------------------------------------------------------------- */

export const LINES = [
  'left',
  'centre',
  'right',
  'top',
  'middle',
  'bottom',
  'across',
  'down',
  'width',
  'height',
] as const;
export type LineUp = (typeof LINES)[number];
export const LINE_LABELS: Readonly<Record<LineUp, string>> = {
  left: 'Align left',
  centre: 'Align centre',
  right: 'Align right',
  top: 'Align top',
  middle: 'Align middle',
  bottom: 'Align bottom',
  across: 'Same room across',
  down: 'Same room down',
  width: 'Same width',
  height: 'Same height',
};
/** The boxes of some items once they are lined up: with each other, or one alone with the width of the page. */
export function linedUp(items: ReadonlyArray<Pick<Item, 'key' | 'box'>>, to: LineUp, room: number): Map<string, Box> {
  const boxes = items.map(one => one.box);
  const alone = boxes.length === 1;
  const left = alone ? 0 : Math.min(...boxes.map(one => one.x));
  const right = alone ? room : Math.max(...boxes.map(one => one.x + one.width));
  const top = Math.min(...boxes.map(one => one.y));
  const bottom = Math.max(...boxes.map(one => one.y + one.height));
  if (to === 'across' || to === 'down') {
    const [start, size] = to === 'across' ? (['x', 'width'] as const) : (['y', 'height'] as const);
    const sorted = [...items].sort((a, b) => a.box[start] - b.box[start]);
    const all = sorted.reduce((sum, one) => sum + one.box[size], 0);
    const gap = ((to === 'across' ? right - left : bottom - top) - all) / Math.max(1, sorted.length - 1);
    let at = to === 'across' ? left : top;
    return new Map(
      sorted.map(one => {
        const box = { ...one.box, [start]: at };
        at += one.box[size] + gap;
        return [one.key, box];
      }),
    );
  }
  const [first] = boxes;
  return new Map(
    items.map(({ key, box }) => {
      const next: Record<Exclude<LineUp, 'across' | 'down'>, Partial<Box>> = {
        left: { x: left },
        centre: { x: (left + right - box.width) / 2 },
        right: { x: right - box.width },
        top: { y: top },
        middle: { y: (top + bottom - box.height) / 2 },
        bottom: { y: bottom - box.height },
        width: { width: first?.width ?? box.width },
        height: { height: first?.height ?? box.height },
      };
      return [key, { ...box, ...next[to] }];
    }),
  );
}
/** Items put where they are asked to go, each in its section. */
export function putAt(format: ReportFormat, text: string, boxes: ReadonlyMap<string, Box>, section?: string): string {
  const { items } = format.read(text);
  return format.write.place(
    text,
    new Map(
      [...boxes].flatMap(([key, box]) => {
        const item = items.get(key);
        return item && !item.fixed ? [[key, { box, section: section ?? item.section }] as const] : [];
      }),
    ),
  );
}
