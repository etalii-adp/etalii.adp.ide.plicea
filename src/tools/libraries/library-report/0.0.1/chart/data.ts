/* What a chart shows, worked out from the rows of its data set: its categories and its series, each with its points.
   What is drawn (draw.ts), what the pointer reads and what the agent is told are all made of it. */
import type { ChartKind } from './kinds';

/* a point of a series: which of its values it has follows from the kind (kinds.ts, Slot) */
export interface ChartPoint {
  readonly value?: number;
  readonly x?: number;
  readonly size?: number;
  readonly low?: number;
  readonly high?: number;
  readonly open?: number;
  readonly close?: number;
  readonly start?: number;
  readonly end?: number;
  /* the colour the report gives this point alone */
  readonly colour?: string;
}
export interface ChartLine {
  readonly name: string;
  readonly kind: ChartKind;
  readonly colour?: string;
  /* one for each category, or as many as there are on a plane; undefined where the data has none */
  readonly points: ReadonlyArray<ChartPoint | undefined>;
}
export type LegendPlace = 'none' | 'top' | 'right' | 'bottom' | 'left';
export interface ChartRange {
  readonly from: number;
  readonly to: number;
  readonly colour?: string;
  readonly label?: string;
}
export interface ChartData {
  readonly kind: ChartKind;
  readonly title: string;
  readonly subtitle?: string;
  readonly categories: readonly string[];
  readonly series: readonly ChartLine[];
  readonly legend: LegendPlace;
  readonly categoryTitle?: string;
  readonly valueTitle?: string;
  readonly min?: number;
  readonly max?: number;
  readonly format?: string;
  /* whether what goes across is dates, and how they are written */
  readonly dates?: boolean;
  readonly acrossFormat?: string;
  readonly labels?: boolean;
  /* the colours the report gives its series, in their order */
  readonly palette?: readonly string[];
  readonly ranges?: readonly ChartRange[];
  readonly unit?: string;
  /* why nothing is shown, where that is so */
  readonly message?: string;
}

/* The colours of the series of a chart whose report names none, on the white of a page: told apart by who sees colours
   otherwise as well, in this order. More series than this fold into the last, Others. */
export const PALETTE = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
] as const;
/** The colour of a series or a part by its place. */
export const colourAt = (data: Pick<ChartData, 'palette'>, at: number): string => {
  const among = data.palette?.length ? data.palette : PALETTE;
  return among[at % among.length] ?? PALETTE[0];
};

/* at most so many parts of a whole have a colour of their own */
const MOST = PALETTE.length;
/** The parts of a whole, the smallest of too many put together as Others. */
export function partsIn(data: ChartData): Array<{ name: string; value: number; colour: string }> {
  const points = data.series[0]?.points ?? [];
  const all = data.categories.flatMap((name, at) => {
    const value = points[at]?.value;
    return value !== undefined && value > 0 ? [{ name, value, colour: points[at]?.colour }] : [];
  });
  const room = Math.max(MOST, data.palette?.length ?? 0);
  const shown = all.length > room ? all.slice(0, room - 1) : all;
  const rest = all.slice(shown.length);
  const others = rest.reduce((sum, one) => sum + one.value, 0);
  return [
    ...shown.map((one, at) => ({ ...one, colour: one.colour ?? colourAt(data, at) })),
    ...(rest.length ? [{ name: `Others (${rest.length})`, value: others, colour: '#8a919e' }] : []),
  ];
}
