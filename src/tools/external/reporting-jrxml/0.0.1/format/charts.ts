/* Which chart of JasperReports each kind of chart is, and which way it lies. */
import type { ChartKind } from '../../../../libraries/library-report/0.0.1/public';
import { namesIn } from '../../../../../core/platform/fields';

const TYPES = {
  column: ['bar', 'Vertical'],
  'column-stacked': ['stackedBar', 'Vertical'],
  bar: ['bar', 'Horizontal'],
  'bar-stacked': ['stackedBar', 'Horizontal'],
  line: ['line'],
  time: ['timeSeries'],
  area: ['area'],
  'area-stacked': ['stackedArea'],
  pie: ['pie'],
  scatter: ['scatter'],
  bubble: ['bubble'],
  'line-xy': ['xyLine'],
  radar: ['radar'],
  stock: ['highLow'],
  candlestick: ['candlestick'],
  gantt: ['gantt'],
  gauge: ['meter'],
  thermometer: ['thermometer'],
} as const satisfies Partial<Record<ChartKind, readonly [string, string?]>>;
export const WRITES = namesIn(TYPES);
/** The chart a kind is written as: its type, and the way it lies where the type can lie either way. */
export function typeFor(kind: ChartKind): readonly [type: string, orientation?: string] {
  if (!Object.hasOwn(TYPES, kind)) {
    throw new Error('JasperReports has no chart of this kind.');
  }
  return TYPES[kind as keyof typeof TYPES];
}
/* the nearest kind of those that are drawn in a way of their own */
const NEAR: Readonly<Record<string, ChartKind>> = {
  pie3D: 'pie',
  xyArea: 'line-xy',
  xyBar: 'line-xy',
  multiAxis: 'line',
};
/** The kind of a chart of a report. */
export function kindFor(type: string, orientation: string | undefined): ChartKind {
  const plain = type.replace(/3D$/, '');
  const lies = orientation === 'Horizontal' ? 'Horizontal' : 'Vertical';
  return (
    (NEAR[type] ??
      WRITES.find(kind => {
        const [own, way] = typeFor(kind);
        return own === plain && (!way || way === lies);
      })) ||
    'column'
  );
}

/* a chart of JasperReports writes a date in its categories as Java does, with its time and its zone: Plicea has it
   write the day, and takes that for the field itself when it reads the report */
const DAY = /^=?new java\.text\.SimpleDateFormat\("d MMM yyyy"\)\.format\((\$F\{\w+\})\)$/;
const BY_DATE = new Set<ChartKind>(['time', 'stock', 'candlestick', 'scatter', 'bubble', 'line-xy']);
export const byDay = (kind: ChartKind, category: string): string =>
  BY_DATE.has(kind) ? category : `new java.text.SimpleDateFormat("d MMM yyyy").format(${category})`;
export const withoutDay = (kind: ChartKind, category: string): string =>
  kind === 'gantt' ? category : (DAY.exec(category)?.[1] ?? category);
