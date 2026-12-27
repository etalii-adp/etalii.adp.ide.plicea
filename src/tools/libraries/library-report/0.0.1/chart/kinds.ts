/* The kinds of chart a report shows, whatever format it is kept in: what each is called and is for, and which values a
   series of it takes. A format says which of them it can write (model/format.ts). */
import { namesIn } from '../../../../../core/platform/fields';

/* the values a point of a series is made of */
export const SLOTS = {
  value: 'Value',
  x: 'Across (X)',
  size: 'Size',
  low: 'Low',
  high: 'High',
  open: 'Open',
  close: 'Close',
  start: 'Start',
  end: 'End',
} as const;
export type Slot = keyof typeof SLOTS;

/* how a kind is drawn: along a row of categories, over two number lines, as parts of a whole, or as one value */
export type ChartForm = 'categories' | 'plane' | 'parts' | 'dial';
export interface KindSaid {
  readonly label: string;
  readonly about: string;
  readonly form: ChartForm;
  readonly slots: readonly Slot[];
  /* the Toolbox's group it is in */
  readonly group: string;
}
const COMPARE = 'Bars and columns';
const TREND = 'Lines and areas';
const SHARE = 'Parts of a whole';
const RELATE = 'Points and ranges';
const ONE = 'One value';

export const CHARTS = {
  column: {
    label: 'Column',
    about: 'Compares amounts side by side.',
    form: 'categories',
    slots: ['value'],
    group: COMPARE,
  },
  'column-stacked': {
    label: 'Stacked column',
    about: 'Compares totals and what they are made of.',
    form: 'categories',
    slots: ['value'],
    group: COMPARE,
  },
  'column-full': {
    label: '100 % column',
    about: 'Compares the shares of each category.',
    form: 'categories',
    slots: ['value'],
    group: COMPARE,
  },
  bar: {
    label: 'Bar',
    about: 'Compares amounts with long names.',
    form: 'categories',
    slots: ['value'],
    group: COMPARE,
  },
  'bar-stacked': {
    label: 'Stacked bar',
    about: 'Compares totals and what they are made of, with long names.',
    form: 'categories',
    slots: ['value'],
    group: COMPARE,
  },
  'bar-full': {
    label: '100 % bar',
    about: 'Compares the shares of each category, with long names.',
    form: 'categories',
    slots: ['value'],
    group: COMPARE,
  },
  line: { label: 'Line', about: 'Shows how amounts change.', form: 'categories', slots: ['value'], group: TREND },
  'line-smooth': {
    label: 'Smooth line',
    about: 'Shows how amounts change, as a curve.',
    form: 'categories',
    slots: ['value'],
    group: TREND,
  },
  'line-stepped': {
    label: 'Stepped line',
    about: 'Shows amounts that stay until they change.',
    form: 'categories',
    slots: ['value'],
    group: TREND,
  },
  time: {
    label: 'Time series',
    about: 'Shows how amounts change, with each date in its place in time.',
    form: 'plane',
    slots: ['x', 'value'],
    group: TREND,
  },
  area: {
    label: 'Area',
    about: 'Shows how an amount changes, filled below.',
    form: 'categories',
    slots: ['value'],
    group: TREND,
  },
  'area-stacked': {
    label: 'Stacked area',
    about: 'Shows how a total and its parts change.',
    form: 'categories',
    slots: ['value'],
    group: TREND,
  },
  'area-full': {
    label: '100 % area',
    about: 'Shows how shares change.',
    form: 'categories',
    slots: ['value'],
    group: TREND,
  },
  pie: { label: 'Pie', about: 'Shows the shares of a few parts.', form: 'parts', slots: ['value'], group: SHARE },
  doughnut: {
    label: 'Doughnut',
    about: 'Shows the shares of a few parts, with the total in the middle.',
    form: 'parts',
    slots: ['value'],
    group: SHARE,
  },
  funnel: {
    label: 'Funnel',
    about: 'Shows how much is left after each step.',
    form: 'parts',
    slots: ['value'],
    group: SHARE,
  },
  pyramid: {
    label: 'Pyramid',
    about: 'Shows parts as the layers of a pyramid.',
    form: 'parts',
    slots: ['value'],
    group: SHARE,
  },
  treemap: {
    label: 'Tree map',
    about: 'Shows many parts as rectangles as large as they are.',
    form: 'parts',
    slots: ['value'],
    group: SHARE,
  },
  sunburst: {
    label: 'Sunburst',
    about: 'Shows parts and the parts of those as rings.',
    form: 'parts',
    slots: ['value'],
    group: SHARE,
  },
  scatter: {
    label: 'Scatter',
    about: 'Shows how two amounts go together.',
    form: 'plane',
    slots: ['x', 'value'],
    group: RELATE,
  },
  bubble: {
    label: 'Bubble',
    about: 'Shows how three amounts go together.',
    form: 'plane',
    slots: ['x', 'value', 'size'],
    group: RELATE,
  },
  'line-xy': {
    label: 'X and Y line',
    about: 'Joins points over two number lines.',
    form: 'plane',
    slots: ['x', 'value'],
    group: RELATE,
  },
  radar: {
    label: 'Radar',
    about: 'Compares a few things on several scores.',
    form: 'categories',
    slots: ['value'],
    group: RELATE,
  },
  'range-column': {
    label: 'Range column',
    about: 'Shows from where to where amounts go.',
    form: 'categories',
    slots: ['low', 'high'],
    group: RELATE,
  },
  'range-area': {
    label: 'Range area',
    about: 'Shows the band between a low and a high.',
    form: 'categories',
    slots: ['low', 'high'],
    group: RELATE,
  },
  stock: {
    label: 'Stock',
    about: 'Shows the high, low, open and close of each day.',
    form: 'categories',
    slots: ['high', 'low', 'open', 'close'],
    group: RELATE,
  },
  candlestick: {
    label: 'Candlestick',
    about: 'Shows the high, low, open and close of each day as candles.',
    form: 'categories',
    slots: ['high', 'low', 'open', 'close'],
    group: RELATE,
  },
  gantt: {
    label: 'Gantt',
    about: 'Shows from when to when tasks run.',
    form: 'categories',
    slots: ['start', 'end'],
    group: RELATE,
  },
  gauge: { label: 'Gauge', about: 'Shows one amount on a dial.', form: 'dial', slots: ['value'], group: ONE },
  thermometer: {
    label: 'Linear gauge',
    about: 'Shows one amount on a straight scale.',
    form: 'dial',
    slots: ['value'],
    group: ONE,
  },
} as const satisfies Readonly<Record<string, KindSaid>>;
export type ChartKind = keyof typeof CHARTS;
export const CHART_KINDS = namesIn(CHARTS);
export const isChartKind = (name: string): name is ChartKind => Object.hasOwn(CHARTS, name);
/** What is said of a kind of chart. */
export const kindSaid = (kind: ChartKind): KindSaid => CHARTS[kind];

/** The plain kind a stacked, a full, a smooth or a stepped one is a way of: column, bar, line or area. */
export const plainOf = (kind: ChartKind): string => kind.replace(/-(?:stacked|full|smooth|stepped)$/, '');
export const isStacked = (kind: ChartKind): boolean => /-(?:stacked|full)$/.test(kind);
export const isFull = (kind: ChartKind): boolean => kind.endsWith('-full');
/** Whether the categories of a kind go down and its amounts across. */
export const isLying = (kind: ChartKind): boolean => plainOf(kind) === 'bar' || kind === 'gantt';
