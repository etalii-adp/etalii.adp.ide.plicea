/* The kinds of chart as a report definition names them: a Type and a Subtype of each series, or a gauge, which is an
   element of its own. */
import type { ChartKind, Slot } from '../../../../libraries/library-report/0.0.1/public';
import { namesIn } from '../../../../../core/platform/fields';

export const TYPES = {
  column: ['Column', 'Plain'],
  'column-stacked': ['Column', 'Stacked'],
  'column-full': ['Column', 'PercentStacked'],
  bar: ['Bar', 'Plain'],
  'bar-stacked': ['Bar', 'Stacked'],
  'bar-full': ['Bar', 'PercentStacked'],
  line: ['Line', 'Plain'],
  'line-smooth': ['Line', 'Smooth'],
  'line-stepped': ['Line', 'Stepped'],
  time: ['Line', 'Plain'],
  area: ['Area', 'Plain'],
  'area-stacked': ['Area', 'Stacked'],
  'area-full': ['Area', 'PercentStacked'],
  pie: ['Shape', 'Pie'],
  doughnut: ['Shape', 'Doughnut'],
  funnel: ['Shape', 'Funnel'],
  pyramid: ['Shape', 'Pyramid'],
  treemap: ['Shape', 'TreeMap'],
  sunburst: ['Shape', 'Sunburst'],
  scatter: ['Scatter', 'Plain'],
  bubble: ['Scatter', 'Bubble'],
  radar: ['Polar', 'Radar'],
  'range-column': ['Range', 'Column'],
  'range-area': ['Range', 'Plain'],
  stock: ['Range', 'Stock'],
  candlestick: ['Range', 'Candlestick'],
  gantt: ['Range', 'Bar'],
} as const satisfies Partial<Record<ChartKind, readonly [string, string]>>;
export const DIALS = ['gauge', 'thermometer'] as const;
export const WRITES = [...Object.keys(TYPES), ...DIALS] as ChartKind[];

/** The kind a type and a subtype of a series name. */
export function kindOfType(type: string, subtype: string): ChartKind {
  const plain = subtype.replace(/^Exploded/, '') || 'Plain';
  const found = namesIn(TYPES).find(
    kind => TYPES[kind][0].toLowerCase() === type.toLowerCase() && TYPES[kind][1].toLowerCase() === plain.toLowerCase(),
  );
  const first: Readonly<Record<string, ChartKind>> = {
    bar: 'bar',
    line: 'line',
    area: 'area',
    shape: 'pie',
    scatter: 'scatter',
    polar: 'radar',
    range: 'range-area',
  };
  return found ?? first[type.toLowerCase()] ?? 'column';
}
/* the values of a point by the element each is written in; those of a stock have names of their own */
const NAMES: Readonly<Record<Slot, string>> = {
  value: 'Y',
  x: 'X',
  size: 'Size',
  low: 'Low',
  high: 'High',
  open: 'Start',
  close: 'End',
  start: 'Low',
  end: 'High',
};
/** The element of a point's values a slot is written in. */
export const elementOf = (slot: Slot): string => NAMES[slot];
