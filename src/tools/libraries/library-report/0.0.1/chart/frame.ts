/* The frame of a chart: its title, legend and axes, and the shapes and colours all charts are drawn with. */
import type { ChartData, ChartLine, ChartPoint } from './data';
import { linesIn, shortened, textWidth } from '../layout/text';
import { formatted } from '../format/values';
import { isFull, isStacked, kindSaid, plainOf } from './kinds';
import { nonZero } from '../../../../../core/platform/present';

export interface Shape {
  readonly tag: 'rect' | 'path' | 'circle' | 'line' | 'text';
  readonly at: Readonly<Record<string, string | number>>;
  readonly text?: string;
  /* what the pointer is told on it, a line for each thing said */
  readonly tip?: string;
}
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const INK = '#1f2430';
const SOFT = '#5b6270';
export const GRID = '#e4e6eb';
export const AXIS = '#b9bdc7';
export const PAPER = '#ffffff';
export const SIZE = 8;
const TITLE = 11;
export const n = (value: number): number => Math.round(value * 100) / 100;

export const text = (
  x: number,
  y: number,
  said: string,
  more: { size?: number; colour?: string; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; turn?: number } = {},
): Shape => ({
  tag: 'text',
  at: {
    x: n(x),
    y: n(y),
    'font-size': more.size ?? SIZE,
    fill: more.colour ?? SOFT,
    ...(more.anchor && more.anchor !== 'start' ? { 'text-anchor': more.anchor } : {}),
    ...(more.bold ? { 'font-weight': 600 } : {}),
    ...(more.turn ? { transform: `rotate(${more.turn} ${n(x)} ${n(y)})` } : {}),
  },
  text: said,
});
export const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 0.75): Shape => ({
  tag: 'line',
  at: { x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2), stroke, 'stroke-width': width },
});
export const path = (d: string, at: Shape['at'], tip?: string): Shape => ({
  tag: 'path',
  at: { d, ...at },
  ...(tip === undefined ? {} : { tip }),
});
/* a bar from its baseline, its far end rounded: a box, and the side its value ends at */
export function bar(box: Box, end: 'up' | 'down' | 'right' | 'left' | 'none'): string {
  const { x, y, width: w, height: h } = box;
  const r = end === 'none' ? 0 : Math.min(3, w / 2, h / 2, end === 'up' || end === 'down' ? h : w);
  const [tl, tr, br, bl] = [
    end === 'up' || end === 'left' ? r : 0,
    end === 'up' || end === 'right' ? r : 0,
    end === 'down' || end === 'right' ? r : 0,
    end === 'down' || end === 'left' ? r : 0,
  ];
  const corner = (radius: number, dx: number, dy: number): string =>
    radius ? `a${n(radius)} ${n(radius)} 0 0 1 ${n(dx * radius)} ${n(dy * radius)}` : '';
  return `M${n(x + tl)} ${n(y)}H${n(x + w - tr)}${corner(tr, 1, 1)}V${n(y + h - br)}${corner(br, -1, 1)}H${n(x + bl)}${corner(bl, -1, -1)}V${n(y + tl)}${corner(tl, 1, -1)}Z`;
}
export interface At {
  readonly x: number;
  readonly y: number;
}
/* a line through some places: straight, stepped, or a curve that never goes past them */
export function through(places: readonly At[], way: 'straight' | 'smooth' | 'stepped'): string {
  let d = '';
  places.forEach((at, i) => {
    const was = places[i - 1];
    if (!was) {
      d += `M${n(at.x)} ${n(at.y)}`;
    } else if (way === 'stepped') {
      d += `H${n(at.x)}V${n(at.y)}`;
    } else if (way === 'smooth') {
      const slope = (k: number): number => {
        const [a, b, c] = [places[k - 1], places[k], places[k + 1]];
        if (!a || !b || !c) {
          return 0;
        }
        const [left, right] = [(b.y - a.y) / (b.x - a.x || 1), (c.y - b.y) / (c.x - b.x || 1)];
        return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
      };
      const third = (at.x - was.x) / 3;
      d += `C${n(was.x + third)} ${n(was.y + slope(i - 1) * third)} ${n(at.x - third)} ${n(at.y - slope(i) * third)} ${n(at.x)} ${n(at.y)}`;
    } else {
      d += `L${n(at.x)} ${n(at.y)}`;
    }
  });
  return d;
}
/* the places of a line without the gaps in it, each stretch by itself */
export function stretches<T>(points: ReadonlyArray<T | undefined>): T[][] {
  const found: T[][] = [];
  let now: T[] = [];
  for (const one of points) {
    if (one === undefined) {
      if (now.length) {
        found.push(now);
      }
      now = [];
    } else {
      now.push(one);
    }
  }
  return now.length ? [...found, now] : found;
}
export const wayOf = (kind: string): 'straight' | 'smooth' | 'stepped' =>
  kind.endsWith('-smooth') ? 'smooth' : kind.endsWith('-stepped') ? 'stepped' : 'straight';

/* ---- what stands around a chart ------------------------------------------------------------------------------------ */

/* the title at the top, the legend at its side: what is left is the chart's */
export function framed(
  data: ChartData,
  width: number,
  height: number,
  names: ReadonlyArray<readonly [string, string]>,
): { shapes: Shape[]; box: Box } {
  const shapes: Shape[] = [];
  let box: Box = { x: 6, y: 6, width: width - 12, height: height - 12 };
  if (data.title) {
    shapes.push(
      text(box.x, box.y + TITLE * 0.85, shortened(data.title, box.width, TITLE, true), {
        size: TITLE,
        colour: INK,
        bold: true,
      }),
    );
    box = { ...box, y: box.y + TITLE + 5, height: box.height - TITLE - 5 };
  }
  if (data.subtitle) {
    shapes.push(text(box.x, box.y + SIZE * 0.8, shortened(data.subtitle, box.width, SIZE)));
    box = { ...box, y: box.y + SIZE + 5, height: box.height - SIZE - 5 };
  }
  if (data.legend === 'none' || !names.length || box.height < 40) {
    return { shapes, box };
  }
  const mark = (x: number, y: number, colour: string): Shape => ({
    tag: 'rect',
    at: { x: n(x), y: n(y), width: 7, height: 7, rx: 2, fill: colour },
  });
  if (data.legend === 'left' || data.legend === 'right') {
    const widest = Math.min(box.width * 0.35, Math.max(...names.map(([name]) => textWidth(name, SIZE))) + 13);
    const x = data.legend === 'left' ? box.x : box.x + box.width - widest;
    const fits = Math.max(1, Math.floor(box.height / 13));
    names.slice(0, fits).forEach(([name, colour], at) => {
      const y = box.y + 2 + at * 13;
      const more = at === fits - 1 && names.length > fits;
      shapes.push(
        ...(more ? [] : [mark(x, y, colour)]),
        text(x + 11, y + 6.6, more ? `and ${names.length - at} more` : shortened(name, widest - 11, SIZE)),
      );
    });
    return {
      shapes,
      box: { ...box, x: data.legend === 'left' ? box.x + widest + 8 : box.x, width: box.width - widest - 8 },
    };
  }
  /* above or below: in rows, as many as they take, two at most */
  const rows: Array<Array<readonly [string, string, number]>> = [[]];
  let used = 0;
  for (const [name, colour] of names) {
    const said = shortened(name, box.width - 12, SIZE);
    const wide = textWidth(said, SIZE) + 22;
    if (used && used + wide > box.width + 8) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1)?.push([said, colour, used]);
    used += wide;
  }
  const shown = rows.slice(0, 3);
  const high = shown.length * 13 + 3;
  const top = data.legend === 'top' ? box.y : box.y + box.height - high + 5;
  shown.forEach((row, at) => {
    for (const [said, colour, x] of row) {
      shapes.push(mark(box.x + x, top + at * 13, colour), text(box.x + x + 11, top + at * 13 + 6.6, said));
    }
  });
  return {
    shapes,
    box: { ...box, y: data.legend === 'top' ? box.y + high : box.y, height: box.height - high },
  };
}
export const nothing = (box: Box, message: string): Shape[] => {
  const lines = linesIn(message, box.width - 10, SIZE).slice(0, 6);
  return lines.map((said, at) =>
    text(box.x + box.width / 2, box.y + box.height / 2 + (at - (lines.length - 1) / 2) * 11, said, {
      anchor: 'middle',
    }),
  );
};
/* an amount as the report writes it, or short where it says nothing */
export const amount = (data: ChartData, value: number): string =>
  data.format
    ? formatted(value, data.format)
    : formatted(value, Math.abs(value) >= 1000 ? '#,##0.##' : Math.abs(value) >= 1 ? '0.##' : '0.####');
export const across = (data: ChartData, value: number, format = ''): string =>
  data.dates
    ? formatted(new Date(value), data.acrossFormat ?? (format || 'd MMM yyyy'))
    : amount({ ...data, format: data.acrossFormat ?? '' }, value);

/* ---- over categories ------------------------------------------------------------------------------------------------ */

/* the amounts a point of a line is drawn at: of its values those its kind takes */
export const numbersOf = (one: ChartLine, point: ChartPoint | undefined): number[] =>
  kindSaid(one.kind).slots.flatMap(slot => point?.[slot] ?? []);
/* where each point of the stacked series starts and ends, by the kind that is stacked */
export function stacked(data: ChartData): Map<ChartLine, Array<readonly [from: number, to: number] | undefined>> {
  const found = new Map<ChartLine, Array<readonly [number, number] | undefined>>();
  for (const kind of new Set(data.series.map(one => plainOf(one.kind)))) {
    const own = data.series.filter(one => plainOf(one.kind) === kind && isStacked(one.kind));
    const totals = data.categories.map((_, at) =>
      own.reduce((sum, one) => sum + Math.abs(one.points[at]?.value ?? 0), 0),
    );
    const [up, down] = [data.categories.map(() => 0), data.categories.map(() => 0)];
    for (const one of own) {
      found.set(
        one,
        data.categories.map((_, at) => {
          const said = one.points[at]?.value;
          if (said === undefined) {
            return undefined;
          }
          const value = isFull(one.kind) ? said / (nonZero(totals[at]) ?? 1) : said;
          const side = value < 0 ? down : up;
          const from = side[at] ?? 0;
          side[at] = from + value;
          return [from, from + value] as const;
        }),
      );
    }
  }
  return found;
}
