/* What a chart of a report shows, worked out from the rows it goes through: every row gives each series a point, under
   the name and in the category its expressions say at that row. A dial shows what its value has come to at the last. */
import {
  formatted,
  numberOf,
  textOfValue,
  type ChartData,
  type ChartPoint,
  type ChartSaid,
  type Slot,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { attributeAt, chartPaths } from './reading/dialect';
import { saidIn, type Where } from './evaluate';
import { membersIn } from '../../../../../core/platform/fields';

const wordsOf = (said: string, where: Where): string => textOfValue(saidIn(said, where));
const amountOf = (said: string, where: Where): number | undefined => {
  const value = said ? saidIn(said, where) : null;
  return value === null ? undefined : numberOf(value);
};
const labelOf = (value: Value, format: string | undefined): string =>
  value === null ? '' : formatted(value, format ?? (value instanceof Date ? 'd MMM yyyy' : ''));

/** What a chart shows: around is where it stands on the report, and rows what holds at each of the rows it runs. JasperReports gathers
    nothing itself: a second row with a category takes the place of the first, and a pie refuses it, which tell says. */
export function plotted(
  element: XmlElement,
  said: ChartSaid,
  around: Where,
  rows: readonly Where[],
  tell: (message: string) => void,
): ChartData {
  const paths = chartPaths(element);
  const acrossFormat = attributeAt(element, paths.acrossFormat);
  const [min, max] = [amountOf(said.min, around), amountOf(said.max, around)];
  const base = {
    kind: said.kind,
    title: wordsOf(said.title, around),
    ...(said.subtitle ? { subtitle: wordsOf(said.subtitle, around) } : {}),
    legend: said.legend,
    ...(said.categoryTitle ? { categoryTitle: wordsOf(said.categoryTitle, around) } : {}),
    ...(said.valueTitle ? { valueTitle: wordsOf(said.valueTitle, around) } : {}),
    ...(said.format ? { format: said.format } : {}),
    ...(said.labels ? { labels: true } : {}),
    ...(said.palette.length ? { palette: said.palette } : {}),
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
  };
  const [only] = said.series;
  if (said.kind === 'gauge' || said.kind === 'thermometer') {
    const last = rows.at(-1);
    const value = last && amountOf(only?.values.value ?? '', last);
    return {
      ...base,
      categories: [],
      ranges: said.ranges,
      series: [{ name: only?.name ?? '', kind: said.kind, points: value === undefined ? [] : [{ value }] }],
    };
  }
  const isPlane = ['scatter', 'bubble', 'line-xy', 'time'].includes(said.kind);
  const categories = new Map<string, number>();
  const lines = new Map<string, Array<ChartPoint | undefined>>();
  let dates = false;
  for (const where of rows) {
    for (const series of said.series) {
      const name = said.kind === 'pie' ? '' : wordsOf(said.group || series.name, where);
      const point: Partial<Record<Slot, number>> = {};
      for (const [slot, value] of membersIn(series.values)) {
        const come = saidIn(value, where);
        const number = come === null ? undefined : numberOf(come);
        const isMoment = slot === 'start' || slot === 'end' || (slot === 'x' && said.kind === 'time');
        if (come !== null && come instanceof Date !== isMoment) {
          tell(
            isMoment
              ? `JasperReports takes a date here, and the chart gives it "${textOfValue(come)}".`
              : `JasperReports takes a number here, and the chart gives it "${textOfValue(come)}".`,
          );
        }
        if (number !== undefined) {
          point[slot] = number;
          dates ||= come instanceof Date && slot !== 'value';
        }
      }
      let points = lines.get(name);
      if (!points) {
        points = [];
        lines.set(name, points);
      }
      if (isPlane) {
        if (point.x !== undefined && point.value !== undefined) {
          points.push(point);
        }
        continue;
      }
      const across = said.category ? saidIn(said.category, where) : null;
      if (['stock', 'candlestick'].includes(said.kind) && !(across instanceof Date)) {
        tell('JasperReports shows prices by date: give the chart a category that is a date.');
      }
      if (said.kind === 'gantt' && across !== null && typeof across !== 'string') {
        tell('JasperReports takes a text as the name of a task: give the chart a category that is a text.');
      }
      const category = labelOf(across, acrossFormat);
      let at = categories.get(category);
      if (at === undefined) {
        at = categories.size;
        categories.set(category, at);
      } else if (said.kind === 'pie') {
        tell(
          `JasperReports refuses this pie: more than one row is "${category}". Give the pie data with one row for each slice.`,
        );
      }
      if (Object.keys(point).length) {
        points[at] = point;
      }
    }
  }
  return {
    ...base,
    categories: [...categories.keys()],
    series: [...lines].map(([name, points]) => ({
      name: name || (only?.name ?? ''),
      kind: said.kind,
      points: isPlane
        ? said.kind === 'time'
          ? [...points].sort((a, b) => (a?.x ?? 0) - (b?.x ?? 0))
          : points
        : Array.from({ length: categories.size }, (_, at) => points[at]),
    })),
    ...(dates ? { dates: true } : {}),
    ...(acrossFormat && isPlane ? { acrossFormat } : {}),
  };
}
