/* What a chart or a gauge of a report definition shows, worked out from the rows of its scope: the groups of its
   categories and of its series, and the values of each point where the two meet. */
import {
  childOf,
  colourOf,
  numberOf,
  saidAt,
  under,
  type ChartData,
  type ChartKind,
  type ChartLine,
  type ChartPoint,
  type ChartSaid,
  type Row,
  type Slot,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { comesTo } from './evaluate';
import type { Where } from './functions';
import type { Member } from './members';
import { chartMembers, leavesOf, seriesIn } from './reading/read';
import { filtered, gathered, isHidden, shownAs } from './rows';
import { membersIn } from '../../../../../core/platform/fields';

const wordsOf = (said: string, where: Where): string => shownAs(said, where, undefined);
const amountOf = (said: string, where: Where): number | undefined =>
  said ? numberOf(comesTo(said, where)) : undefined;
interface Leaf {
  readonly where: Where;
  readonly label: Value;
  readonly names: readonly string[];
  /* which of the last members it is of: each has a series of its own */
  readonly index: number;
}
/* the last members of a hierarchy, once for each group: a category for each */
function leaves(
  members: readonly Member[],
  where: Where,
  format: string | undefined,
  names: readonly string[] = [],
  from = 0,
): Leaf[] {
  return members.flatMap((member, m) => {
    const index = from + leavesOf(members.slice(0, m)).length;
    return gathered(member, where)
      .filter(at => !isHidden(member.hidden, at))
      .flatMap(at => {
        const said = member.label ?? member.group?.by[0];
        const label = said === undefined ? null : comesTo(said, at);
        const all = said === undefined ? names : [...names, shownAs(said, at, format)];
        return member.members.length
          ? leaves(member.members, at, format, all, index)
          : [{ where: at, label, names: all, index }];
      });
  });
}
/** What a chart shows in a place of the report. */
export function plotted(chart: XmlElement, said: ChartSaid, where: Where): ChartData {
  const base = {
    kind: said.kind,
    title: wordsOf(said.title, where),
    legend: said.legend,
    ...(said.categoryTitle ? { categoryTitle: wordsOf(said.categoryTitle, where) } : {}),
    ...(said.valueTitle ? { valueTitle: wordsOf(said.valueTitle, where) } : {}),
    ...(said.format ? { format: wordsOf(said.format, where) } : {}),
    ...(said.labels ? { labels: true } : {}),
    ...(said.palette.length ? { palette: said.palette } : {}),
  };
  const [min, max] = [amountOf(said.min, where), amountOf(said.max, where)];
  const extent = { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
  const rows = filtered(where.rows, childOf(chart, 'Filters'), where);
  const at: Where = { ...where, rows, region: rows };
  if (said.kind === 'gauge' || said.kind === 'thermometer') {
    const [only] = said.series;
    const value = amountOf(only?.values.value ?? '', at);
    return {
      ...base,
      ...extent,
      categories: [],
      ranges: said.ranges,
      series: [
        {
          name: only?.name ?? '',
          kind: said.kind,
          ...(only?.colour ? { colour: only.colour } : {}),
          points: value === undefined ? [] : [{ value }],
        },
      ],
    };
  }
  const across = under(chart, 'ChartAreas/ChartArea/ChartCategoryAxes/ChartAxis');
  const acrossFormat = saidAt(across, 'Style/Format');
  const members = chartMembers(chart, 'ChartCategoryHierarchy');
  const categories = leaves(members, at, acrossFormat);
  const own = chartMembers(chart, 'ChartSeriesHierarchy');
  const splits = own.some(one => one.group);
  const lines = splits ? leaves(own, at, undefined) : [];
  const all = seriesIn(chart);
  const inside = (rows: readonly Row[]): ((row: Row) => boolean) => {
    const among = new Set(rows);
    return row => among.has(row);
  };
  const isPlane = said.kind === 'scatter' || said.kind === 'bubble' || said.kind === 'time';
  const colourSaid = all.map(
    one => saidAt(under(one, 'ChartDataPoints/ChartDataPoint'), 'Style/Color') ?? saidAt(one, 'Style/Color'),
  );
  const seen = { dates: false };
  const pointsOf = (index: number, line: Leaf | undefined): Array<ChartPoint | undefined> => {
    const series = said.series[index];
    if (!series) {
      return [];
    }
    const isIn = line && inside(line.where.rows);
    return categories.map(category => {
      const own = isIn ? category.where.rows.filter(isIn) : category.where.rows;
      if (!own.length && (isIn || rows.length)) {
        return undefined;
      }
      const here: Where = {
        ...category.where,
        rows: own,
        scopes: new Map([...category.where.scopes, ...(line?.where.scopes ?? [])]),
      };
      const point: Partial<Record<Slot, number>> = {};
      for (const [slot, value] of membersIn(series.values)) {
        const come = slot === 'x' && said.kind === 'time' ? category.label : comesTo(value, here);
        const number = numberOf(come);
        if (number !== undefined && come !== null) {
          point[slot] = number;
          seen.dates ||= come instanceof Date;
        }
      }
      const colour = colourSaid[index]?.startsWith('=') ? colourOf(wordsOf(colourSaid[index], here)) : undefined;
      return Object.keys(point).length ? { ...point, ...(colour ? { colour } : {}) } : undefined;
    });
  };
  const nameOf = (index: number): string => wordsOf(said.series[index]?.name ?? '', at);
  const kindOf = (index: number): ChartKind => said.series[index]?.kind ?? said.kind;
  const series: ChartLine[] = splits
    ? lines.map((line): ChartLine => ({
        name: line.names.join(' · '),
        kind: kindOf(line.index),
        points: pointsOf(line.index, line),
      }))
    : all.map((_, index) => {
        const colour = said.series[index]?.colour;
        return {
          name: nameOf(index),
          kind: kindOf(index),
          ...(colour ? { colour } : {}),
          points: pointsOf(index, undefined),
        };
      });
  const message = saidAt(chart, 'ChartNoDataMessage/Caption');
  return {
    ...base,
    ...extent,
    categories: isPlane ? [] : categories.map(one => one.names.join(', ')),
    series: isPlane ? series.map(one => ({ ...one, points: one.points.filter(Boolean) })) : series,
    ...(seen.dates ? { dates: true } : {}),
    ...(acrossFormat && isPlane ? { acrossFormat } : {}),
    ...(message ? { message: wordsOf(message, where) } : {}),
  };
}
