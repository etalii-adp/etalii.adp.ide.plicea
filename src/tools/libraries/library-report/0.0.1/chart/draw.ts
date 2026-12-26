/* A chart as the shapes it is drawn with, on the white of a report's page (client/chart.tsx draws them): thin marks on
   a quiet grid, its amounts from a baseline, a legend where there is more than one series, and what each mark says when
   the pointer is on it. Every kind (kinds.ts) is drawn from the same data (data.ts), in points, so that a chart is the
   same on a page, in the designer and on a card. */
import { linesIn, shortened, textWidth } from '../layout/text';
import { formatted } from '../model/values';
import { colourAt, partsIn, type ChartData, type ChartLine, type ChartPoint } from './data';
import { isFull, isLying, isStacked, kindSaid, plainOf } from './kinds';
import { scaleOf, timeOf, type Scale } from './scale';

export interface Shape {
  readonly tag: 'rect' | 'path' | 'circle' | 'line' | 'text';
  readonly at: Readonly<Record<string, string | number>>;
  readonly text?: string;
  /* what the pointer is told on it, a line for each thing said */
  readonly tip?: string;
}
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const INK = '#1f2430';
const SOFT = '#5b6270';
const GRID = '#e4e6eb';
const AXIS = '#b9bdc7';
const PAPER = '#ffffff';
const SIZE = 8;
const TITLE = 11;
const n = (value: number): number => Math.round(value * 100) / 100;

const text = (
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
const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 0.75): Shape => ({
  tag: 'line',
  at: { x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2), stroke, 'stroke-width': width },
});
const path = (d: string, at: Shape['at'], tip?: string): Shape => ({
  tag: 'path',
  at: { d, ...at },
  ...(tip === undefined ? {} : { tip }),
});
/* a bar from its baseline, its far end rounded: a box, and the side its value ends at */
function bar(box: Box, end: 'up' | 'down' | 'right' | 'left' | 'none'): string {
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
interface At {
  readonly x: number;
  readonly y: number;
}
/* a line through some places: straight, stepped, or a curve that never goes past them */
function through(places: readonly At[], way: 'straight' | 'smooth' | 'stepped'): string {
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
function stretches<T>(points: ReadonlyArray<T | undefined>): T[][] {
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
const wayOf = (kind: string): 'straight' | 'smooth' | 'stepped' =>
  kind.endsWith('-smooth') ? 'smooth' : kind.endsWith('-stepped') ? 'stepped' : 'straight';

/* ---- what stands around a chart ------------------------------------------------------------------------------------ */

/* the title at the top, the legend at its side: what is left is the chart's */
function framed(data: ChartData, width: number, height: number, names: ReadonlyArray<readonly [string, string]>) {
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
const nothing = (box: Box, message: string): Shape[] => {
  const lines = linesIn(message, box.width - 10, SIZE).slice(0, 6);
  return lines.map((said, at) =>
    text(box.x + box.width / 2, box.y + box.height / 2 + (at - (lines.length - 1) / 2) * 11, said, {
      anchor: 'middle',
    }),
  );
};
/* an amount as the report writes it, or short where it says nothing */
const amount = (data: ChartData, value: number): string =>
  data.format
    ? formatted(value, data.format)
    : formatted(value, Math.abs(value) >= 1000 ? '#,##0.##' : Math.abs(value) >= 1 ? '0.##' : '0.####');
const across = (data: ChartData, value: number, format = ''): string =>
  data.dates
    ? formatted(new Date(value), data.acrossFormat ?? (format || 'd MMM yyyy'))
    : amount({ ...data, format: data.acrossFormat ?? '' }, value);

/* ---- over categories ------------------------------------------------------------------------------------------------ */

/* the amounts a point of a line is drawn at: of its values those its kind takes */
const numbersOf = (one: ChartLine, point: ChartPoint | undefined): number[] =>
  kindSaid(one.kind).slots.flatMap(slot => point?.[slot] ?? []);
/* where each point of the stacked series starts and ends, by the kind that is stacked */
function stacked(data: ChartData): Map<ChartLine, Array<readonly [from: number, to: number] | undefined>> {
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
          const value = isFull(one.kind) ? said / (totals[at] || 1) : said;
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

function overCategories(data: ChartData, width: number, height: number): Shape[] {
  const lying = isLying(data.kind);
  const gantt = data.kind === 'gantt';
  const full = data.series.some(one => isFull(one.kind));
  const names = data.series.map((one, at) => [one.name, one.colour ?? colourAt(data, at)] as const);
  const { shapes, box } = framed(data, width, height, data.series.length > 1 ? names : []);
  const stacks = stacked(data);
  const all = data.series.flatMap(one =>
    stacks.has(one)
      ? (stacks.get(one) ?? []).flatMap(range => range ?? [])
      : one.points.flatMap(point => numbersOf(one, point)),
  );
  if (!data.categories.length || !all.length) {
    return [...shapes, ...nothing(box, data.message ?? 'There is no data to show.')];
  }
  /* bars and areas are amounts from 0; a line may start higher where that shows how it changes */
  const filled = data.series.some(one => ['column', 'bar', 'area'].includes(plainOf(one.kind)));
  const ranges = {
    ...(data.min === undefined ? {} : { min: data.min }),
    ...(data.max === undefined ? {} : { max: data.max }),
  };
  const room = lying ? box.width : box.height;
  const time = gantt && data.dates ? timeOf(all, Math.max(2, Math.round(room / 70))) : undefined;
  const scale: Scale =
    time ??
    scaleOf(all, {
      ...(full ? { min: 0, max: 1 } : ranges),
      zero: filled && data.min === undefined,
      steps: Math.max(2, Math.min(6, Math.round(room / (lying ? 70 : 32)))),
    });
  const written = (value: number): string =>
    time ? across(data, value, time.format) : full ? `${Math.round(value * 100)} %` : amount(data, value);
  const titles = {
    below: lying ? data.valueTitle : data.categoryTitle,
    beside: lying ? data.categoryTitle : data.valueTitle,
  };
  const count = data.categories.length;

  /* the room of the labels at the left and below */
  const sideLabels = lying ? data.categories : scale.ticks.map(written);
  const widest = Math.max(0, ...sideLabels.map(one => textWidth(one, SIZE)));
  const left = Math.min(widest + 6, box.width * (lying ? 0.38 : 0.3)) + (titles.beside ? 12 : 0);
  const plotX = box.x + left;
  const plotWidth = Math.max(10, box.width - left - (lying ? 8 : 2));
  const band = lying ? 0 : plotWidth / count;
  const wide = lying ? 0 : Math.max(...data.categories.map(one => textWidth(one, SIZE)));
  /* names below that do not fit beside each other are slanted, or only some of them are written */
  const step = lying || wide + 4 <= band ? 1 : count > 16 ? Math.ceil(Math.min(wide + 6, 60) / band) : 1;
  const slanted = !lying && step === 1 && wide + 4 > band;
  const below = (slanted ? Math.min(wide, 60) * 0.72 + 10 : 13) + (titles.below ? 11 : 0);
  const plot: Box = { x: plotX, y: box.y + 4, width: plotWidth, height: Math.max(10, box.height - below - 4) };
  const size = (lying ? plot.height : plot.width) / count;
  const middle = (at: number): number => (lying ? plot.y : plot.x) + size * (at + 0.5);
  const place = (value: number): number => {
    const part = Math.min(1, Math.max(0, (value - scale.from) / (scale.to - scale.from || 1)));
    return lying ? plot.x + part * plot.width : plot.y + plot.height * (1 - part);
  };
  const zero = place(Math.min(scale.to, Math.max(scale.from, 0)));

  for (const tick of scale.ticks) {
    const at = place(tick);
    shapes.push(
      ...(lying
        ? [
            line(at, plot.y, at, plot.y + plot.height, tick === 0 ? AXIS : GRID),
            text(at, plot.y + plot.height + 11, written(tick), { anchor: 'middle' }),
          ]
        : [
            line(plot.x, at, plot.x + plot.width, at, tick === 0 ? AXIS : GRID),
            text(plot.x - 5, at + 2.8, written(tick), { anchor: 'end' }),
          ]),
    );
  }
  data.categories.forEach((name, at) => {
    if (lying) {
      const thin = Math.max(1, Math.ceil(11 / size));
      if (at % thin === 0) {
        shapes.push(
          text(plot.x - 6, middle(at) + 2.8, shortened(name, left - 5 - (titles.beside ? 12 : 0), SIZE), {
            anchor: 'end',
          }),
        );
      }
    } else if (at % step === 0) {
      shapes.push(
        slanted
          ? text(middle(at) + 3, plot.y + plot.height + 9, shortened(name, 60, SIZE), { anchor: 'end', turn: -45 })
          : text(middle(at), plot.y + plot.height + 11, name, { anchor: 'middle' }),
      );
    }
  });
  if (titles.below) {
    shapes.push(text(plot.x + plot.width / 2, box.y + box.height - 1, titles.below, { anchor: 'middle' }));
  }
  if (titles.beside) {
    shapes.push(text(box.x + 7, plot.y + plot.height / 2, titles.beside, { anchor: 'middle', turn: -90 }));
  }

  /* bars stand beside each other, those that are stacked as one */
  const isBar = (one: ChartLine): boolean =>
    ['column', 'bar', 'range-column', 'gantt', 'candlestick', 'stock'].includes(plainOf(one.kind));
  const places: Array<ChartLine | 'stack'> = [];
  for (const one of data.series.filter(isBar)) {
    if (isStacked(one.kind) || gantt) {
      if (!places.includes('stack')) {
        places.push('stack');
      }
    } else {
      places.push(one);
    }
  }
  const thick = Math.min(24, Math.max(1, (size * 0.72 - (places.length - 1) * 1.5) / Math.max(1, places.length)));
  const sideOf = (one: ChartLine, at: number): number => {
    const index = places.indexOf(isStacked(one.kind) || gantt ? 'stack' : one);
    const whole = places.length * thick + (places.length - 1) * 1.5;
    return middle(at) - whole / 2 + index * (thick + 1.5);
  };
  /* labels that would touch each other are left out */
  let labelled: Box[] = [];
  const label = (x: number, y: number, said: string, anchor: 'start' | 'middle' | 'end'): void => {
    const long = textWidth(said, 7.5);
    const at: Box = {
      x: anchor === 'middle' ? x - long / 2 : anchor === 'end' ? x - long : x,
      y: y - 7,
      width: long,
      height: 8.5,
    };
    const touches = labelled.some(
      one =>
        at.x < one.x + one.width && one.x < at.x + at.width && at.y < one.y + one.height && one.y < at.y + at.height,
    );
    if (!touches && at.x >= 0 && at.x + long <= width) {
      labelled = [...labelled, at];
      shapes.push(text(x, y, said, { size: 7.5, colour: INK, anchor }));
    }
  };
  const several = data.series.length > 1;
  const tipOf = (one: ChartLine, at: number, said: string): string =>
    `${data.categories[at] ?? ''}${several ? `\n${one.name}` : ''}\n${said}`;

  data.series.forEach((one, index) => {
    const colour = one.colour ?? colourAt(data, index);
    const kind = plainOf(one.kind);
    const stack = stacks.get(one);
    const says = (at: number, value: number): string =>
      isFull(one.kind) && stack?.[at]
        ? `${amount(data, value)} (${Math.round(Math.abs(stack[at][1] - stack[at][0]) * 100)} %)`
        : amount(data, value);
    if (kind === 'column' || kind === 'bar') {
      one.points.forEach((point, at) => {
        const value = point?.value;
        /* nothing on a stack takes no room on it */
        if (value === undefined || (stack && value === 0)) {
          return;
        }
        const [from, to] = stack?.[at] ?? [0, value];
        const [a, b] = [stack ? place(from) : zero, place(to)];
        const [low, high] = [Math.min(a, b), Math.max(a, b)];
        const side = sideOf(one, at);
        /* a gap of the paper between the parts of a stack */
        const gap = stack && high - low > 2 && from !== 0 ? 1 : 0;
        const last =
          !stack ||
          !data.series.slice(index + 1).some(other => {
            const next = stacks.get(other)?.[at];
            return next && next[1] !== next[0] && next[1] - next[0] < 0 === value < 0;
          });
        const box: Box = lying
          ? { x: low + (value < 0 ? 0 : gap), y: side, width: Math.max(0.5, high - low - gap), height: thick }
          : { x: side, y: low + (value < 0 ? gap : 0), width: thick, height: Math.max(0.5, high - low - gap) };
        const end = !last ? 'none' : lying ? (value < 0 ? 'left' : 'right') : value < 0 ? 'down' : 'up';
        shapes.push(path(bar(box, end), { fill: point?.colour ?? colour }, tipOf(one, at, says(at, value))));
        if (data.labels && !stack) {
          if (lying) {
            label(
              value < 0 ? low - 3 : high + 3,
              side + thick / 2 + 2.6,
              amount(data, value),
              value < 0 ? 'end' : 'start',
            );
          } else {
            label(side + thick / 2, value < 0 ? high + 9 : low - 3, amount(data, value), 'middle');
          }
        }
      });
      return;
    }
    if (kind === 'line' || kind === 'area') {
      const at = one.points.map((point, i) => {
        const value = point?.value;
        return value === undefined ? undefined : { i, value, x: middle(i), y: place(stack?.[i]?.[1] ?? value) };
      });
      for (const run of stretches(at)) {
        const d = through(run, wayOf(one.kind));
        const [first, end] = [run[0], run.at(-1)];
        if (kind === 'area' && first && end) {
          const back = [...run].reverse().map(({ i, x }) => ({ x, y: stack ? place(stack[i]?.[0] ?? 0) : zero }));
          shapes.push(
            path(`${d}${back.map(({ x, y }) => `L${n(x)} ${n(y)}`).join('')}Z`, {
              fill: colour,
              'fill-opacity': stack ? 0.85 : 0.12,
              ...(stack ? { stroke: PAPER, 'stroke-width': 1 } : {}),
            }),
          );
        }
        if (!stack) {
          shapes.push(
            path(d, {
              fill: 'none',
              stroke: colour,
              'stroke-width': 1.6,
              'stroke-linejoin': 'round',
              'stroke-linecap': 'round',
            }),
          );
        }
      }
      const few = count <= 24;
      for (const point of at) {
        if (point) {
          shapes.push({
            tag: 'circle',
            at: {
              cx: n(point.x),
              cy: n(point.y),
              r: few && !stack ? 2.6 : 4,
              fill: few && !stack ? colour : 'transparent',
              ...(few && !stack ? { stroke: PAPER, 'stroke-width': 1.2 } : {}),
            },
            tip: tipOf(one, point.i, says(point.i, point.value)),
          });
          if (data.labels && !stack) {
            label(point.x, point.y - 5, amount(data, point.value), 'middle');
          }
        }
      }
      return;
    }
    if (kind === 'range-area') {
      const at = one.points.map((point, i) =>
        point?.low === undefined || point.high === undefined
          ? undefined
          : { i, x: middle(i), low: point.low, high: point.high },
      );
      for (const run of stretches(at)) {
        const up = through(
          run.map(({ x, high }) => ({ x, y: place(high) })),
          'straight',
        );
        const back = [...run].reverse().map(({ x, low }) => `L${n(x)} ${n(place(low))}`);
        shapes.push(path(`${up}${back.join('')}Z`, { fill: colour, 'fill-opacity': 0.22 }));
        for (const { i, x, low, high } of run) {
          shapes.push(
            path(
              `M${n(x)} ${n(place(low))}V${n(place(high))}`,
              { stroke: 'transparent', 'stroke-width': 8, fill: 'none' },
              tipOf(one, i, `${amount(data, low)} to ${amount(data, high)}`),
            ),
          );
        }
      }
      return;
    }
    /* what goes from an amount to an amount */
    one.points.forEach((point, at) => {
      if (!point) {
        return;
      }
      const [low, high] = gantt ? [point.start, point.end] : [point.low, point.high];
      if (low === undefined || high === undefined) {
        return;
      }
      const side = sideOf(one, at);
      const [a, b] = [Math.min(place(low), place(high)), Math.max(place(low), place(high))];
      if (kind === 'gantt' || kind === 'range-column') {
        const box: Box = lying
          ? { x: a, y: side, width: Math.max(1.5, b - a), height: thick }
          : { x: side, y: a, width: thick, height: Math.max(1.5, b - a) };
        shapes.push({
          tag: 'rect',
          at: {
            x: n(box.x),
            y: n(box.y),
            width: n(box.width),
            height: n(box.height),
            rx: Math.min(3, box.width / 2, box.height / 2),
            fill: point.colour ?? colour,
          },
          tip: tipOf(
            one,
            at,
            `${time ? across(data, low) : amount(data, low)} to ${time ? across(data, high) : amount(data, high)}`,
          ),
        });
        return;
      }
      const x = middle(at);
      const { open, close } = point;
      const rose = open === undefined || close === undefined || close >= open;
      const own = data.series.length > 1 ? colour : rose ? '#008a17' : '#c8372f';
      const said = [
        open === undefined ? '' : `Open ${amount(data, open)}`,
        `High ${amount(data, high)}`,
        `Low ${amount(data, low)}`,
        close === undefined ? '' : `Close ${amount(data, close)}`,
      ].filter(Boolean);
      const arm = Math.min(thick / 2, 5);
      const stem = `M${n(x)} ${n(a)}V${n(b)}`;
      const strokes = { fill: 'none', stroke: own, 'stroke-width': 1.2 };
      if (kind === 'candlestick' && open !== undefined && close !== undefined) {
        const [top, bottom] = [Math.min(place(open), place(close)), Math.max(place(open), place(close))];
        shapes.push(path(stem, strokes), {
          tag: 'rect',
          at: {
            x: n(x - arm),
            y: n(top),
            width: n(arm * 2),
            height: n(Math.max(1, bottom - top)),
            rx: 1,
            fill: rose ? PAPER : own,
            stroke: own,
            'stroke-width': 1.2,
          },
        });
      } else {
        const tick = (value: number | undefined, by: number): string =>
          value === undefined ? '' : `M${n(x)} ${n(place(value))}h${n(by)}`;
        shapes.push(path(stem + tick(open, -arm) + tick(close, arm), strokes));
      }
      shapes.push(
        path(
          stem,
          { stroke: 'transparent', 'stroke-width': n(Math.max(8, size * 0.8)), fill: 'none' },
          tipOf(one, at, said.join('\n')),
        ),
      );
    });
  });
  if (!lying || !gantt) {
    /* the baseline lies over what stands on it */
    shapes.push(
      lying
        ? line(zero, plot.y, zero, plot.y + plot.height, AXIS)
        : line(
            plot.x,
            filled ? zero : plot.y + plot.height,
            plot.x + plot.width,
            filled ? zero : plot.y + plot.height,
            AXIS,
          ),
    );
  }
  return shapes;
}

/* ---- over two number lines ------------------------------------------------------------------------------------------- */

function overPlane(data: ChartData, width: number, height: number): Shape[] {
  const names = data.series.map((one, at) => [one.name, one.colour ?? colourAt(data, at)] as const);
  const { shapes, box } = framed(data, width, height, data.series.length > 1 ? names : []);
  const points = data.series.flatMap(one => one.points).filter(one => one?.x !== undefined && one.value !== undefined);
  if (!points.length) {
    return [...shapes, ...nothing(box, data.message ?? 'There is no data to show.')];
  }
  const xs = points.map(one => one?.x ?? 0);
  const ys = points.map(one => one?.value ?? 0);
  const up = scaleOf(ys, {
    ...(data.min === undefined ? {} : { min: data.min }),
    ...(data.max === undefined ? {} : { max: data.max }),
    steps: Math.max(2, Math.min(6, Math.round(box.height / 32))),
  });
  const wide = Math.max(...up.ticks.map(one => textWidth(amount(data, one), SIZE))) + 6 + (data.valueTitle ? 12 : 0);
  const plot: Box = {
    x: box.x + wide,
    y: box.y + 4,
    width: Math.max(10, box.width - wide - 10),
    height: Math.max(10, box.height - 17 - (data.categoryTitle ? 11 : 0)),
  };
  const steps = Math.max(2, Math.min(8, Math.round(plot.width / 60)));
  const time = data.dates ? timeOf(xs, steps) : undefined;
  const over: Scale = time ?? scaleOf(xs, { steps });
  const px = (value: number): number => plot.x + ((value - over.from) / (over.to - over.from || 1)) * plot.width;
  const py = (value: number): number =>
    plot.y + plot.height * (1 - Math.min(1, Math.max(0, (value - up.from) / (up.to - up.from || 1))));
  for (const tick of up.ticks) {
    shapes.push(
      line(plot.x, py(tick), plot.x + plot.width, py(tick), GRID),
      text(plot.x - 5, py(tick) + 2.8, amount(data, tick), { anchor: 'end' }),
    );
  }
  for (const tick of over.ticks) {
    if (!time) {
      shapes.push(line(px(tick), plot.y, px(tick), plot.y + plot.height, GRID));
    }
    shapes.push(text(px(tick), plot.y + plot.height + 11, across(data, tick, time?.format), { anchor: 'middle' }));
  }
  shapes.push(line(plot.x, plot.y + plot.height, plot.x + plot.width, plot.y + plot.height, AXIS));
  if (data.categoryTitle) {
    shapes.push(text(plot.x + plot.width / 2, box.y + box.height - 1, data.categoryTitle, { anchor: 'middle' }));
  }
  if (data.valueTitle) {
    shapes.push(text(box.x + 7, plot.y + plot.height / 2, data.valueTitle, { anchor: 'middle', turn: -90 }));
  }
  const largest = Math.max(1e-9, ...points.map(one => Math.abs(one?.size ?? 0)));
  const widest = Math.min(plot.width, plot.height) / 9;
  data.series.forEach((one, index) => {
    const colour = one.colour ?? colourAt(data, index);
    const at = one.points
      .filter(point => point?.x !== undefined && point.value !== undefined)
      .map(point => ({ point, x: px(point?.x ?? 0), y: py(point?.value ?? 0) }));
    const joined = one.kind === 'time' || one.kind === 'line-xy';
    if (joined) {
      const run = [...at].sort((a, b) => a.x - b.x);
      shapes.push(
        path(through(run, 'straight'), {
          fill: 'none',
          stroke: colour,
          'stroke-width': 1.6,
          'stroke-linejoin': 'round',
        }),
      );
    }
    /* the largest first, so that none hides a smaller one */
    for (const { point, x, y } of [...at].sort((a, b) => Math.abs(b.point?.size ?? 0) - Math.abs(a.point?.size ?? 0))) {
      const bubble = one.kind === 'bubble' && point?.size !== undefined;
      const many = joined && at.length > 24;
      const r = bubble ? Math.max(2.5, Math.sqrt(Math.abs(point.size ?? 0) / largest) * widest) : joined ? 2.6 : 3.6;
      shapes.push({
        tag: 'circle',
        at: {
          cx: n(x),
          cy: n(y),
          r: n(many ? 4 : r),
          fill: many ? 'transparent' : (point?.colour ?? colour),
          ...(many ? {} : { stroke: PAPER, 'stroke-width': 1.2, ...(bubble ? { 'fill-opacity': 0.75 } : {}) }),
        },
        tip: [
          ...(data.series.length > 1 || one.kind === 'bubble' ? [one.name] : []),
          `${data.categoryTitle ?? (data.dates ? '' : 'X')} ${across(data, point?.x ?? 0)}`.trim(),
          `${data.valueTitle ?? ''} ${amount(data, point?.value ?? 0)}`.trim(),
          ...(point?.size === undefined ? [] : [`Size ${amount(data, point.size)}`]),
        ].join('\n'),
      });
    }
  });
  return shapes;
}

/* ---- parts of a whole ------------------------------------------------------------------------------------------------- */

const share = (value: number, total: number): string => {
  const part = (value / total) * 100;
  return `${part >= 10 || part === 0 ? Math.round(part) : Math.round(part * 10) / 10} %`;
};
/* a part of a ring around a middle, from an angle to an angle in turns */
function ringPart(at: At, from: number, to: number, outer: number, inner: number): string {
  if (to - from > 0.9999) {
    const circle = (r: number, way: number): string =>
      `M${n(at.x)} ${n(at.y - r)}A${n(r)} ${n(r)} 0 1 ${way} ${n(at.x)} ${n(at.y + r)}A${n(r)} ${n(r)} 0 1 ${way} ${n(at.x)} ${n(at.y - r)}Z`;
    return circle(outer, 1) + (inner ? circle(inner, 0) : '');
  }
  const on = (turn: number, r: number): string =>
    `${n(at.x + Math.sin(turn * 2 * Math.PI) * r)} ${n(at.y - Math.cos(turn * 2 * Math.PI) * r)}`;
  const large = to - from > 0.5 ? 1 : 0;
  return inner
    ? `M${on(from, outer)}A${n(outer)} ${n(outer)} 0 ${large} 1 ${on(to, outer)}L${on(to, inner)}A${n(inner)} ${n(inner)} 0 ${large} 0 ${on(from, inner)}Z`
    : `M${n(at.x)} ${n(at.y)}L${on(from, outer)}A${n(outer)} ${n(outer)} 0 ${large} 1 ${on(to, outer)}Z`;
}
/* white letters on a dark colour, dark ones on a light */
export function inkOn(colour: string): string {
  const found = /^#([0-9a-f]{6})$/i.exec(colour);
  if (!found?.[1]) {
    return INK;
  }
  const part = (at: number): number => {
    const value = Number.parseInt((found[1] ?? '').slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(0) + 0.7152 * part(2) + 0.0722 * part(4) > 0.36 ? INK : '#ffffff';
}

/* rectangles as large as some values, in rows that stay near to squares */
function tiled<T extends { readonly value: number }>(parts: readonly T[], box: Box): Array<{ one: T; box: Box }> {
  const found: Array<{ one: T; box: Box }> = [];
  let left = [...parts].sort((a, b) => b.value - a.value);
  let room = box;
  while (left.length) {
    const total = left.reduce((sum, one) => sum + one.value, 0);
    const across = room.width >= room.height;
    const short = Math.max(0.01, Math.min(room.width, room.height));
    const area = (room.width * room.height) / total;
    let taken = 1;
    let best = Infinity;
    for (let count = 1; count <= left.length; count++) {
      const row = left.slice(0, count);
      const sum = row.reduce((all, one) => all + one.value, 0) * area;
      const worst = Math.max(
        ...row.map(one => {
          const [a, b] = [sum / short, (one.value * area * short) / sum];
          return Math.max(a / b, b / a);
        }),
      );
      if (worst > best) {
        break;
      }
      [best, taken] = [worst, count];
    }
    const row = left.slice(0, taken);
    const sum = row.reduce((all, one) => all + one.value, 0);
    const deep = (sum * area) / short;
    let along = 0;
    for (const one of row) {
      const long = (one.value / sum) * short;
      found.push({
        one,
        box: across
          ? { x: room.x, y: room.y + along, width: deep, height: long }
          : { x: room.x + along, y: room.y, width: long, height: deep },
      });
      along += long;
    }
    room = across
      ? { ...room, x: room.x + deep, width: Math.max(0, room.width - deep) }
      : { ...room, y: room.y + deep, height: Math.max(0, room.height - deep) };
    left = left.slice(taken);
  }
  return found;
}

function asParts(data: ChartData, width: number, height: number): Shape[] {
  const nested = data.series.length > 1 && (data.kind === 'treemap' || data.kind === 'sunburst');
  const parts = nested
    ? data.series.map((one, at) => ({
        name: one.name,
        value: one.points.reduce((sum, point) => sum + Math.max(0, point?.value ?? 0), 0),
        colour: one.colour ?? colourAt(data, at),
      }))
    : partsIn(data);
  const total = parts.reduce((sum, one) => sum + one.value, 0);
  /* a funnel and a tree map name their parts themselves */
  const names =
    data.kind === 'treemap' && !nested
      ? []
      : data.kind === 'funnel' || data.kind === 'pyramid'
        ? []
        : parts.map(one => [one.name, one.colour] as const);
  const { shapes, box } = framed(data, width, height, names);
  if (!total) {
    return [...shapes, ...nothing(box, data.message ?? 'There is no data to show.')];
  }
  const tip = (name: string, value: number, of = total): string =>
    `${name}\n${amount(data, value)} (${share(value, of)})`;
  const inside = (one: ChartLine): Array<{ name: string; value: number }> =>
    data.categories.flatMap((name, at) => {
      const value = one.points[at]?.value;
      return value !== undefined && value > 0 ? [{ name, value }] : [];
    });
  if (data.kind === 'treemap') {
    for (const { one, box: tile } of tiled(parts, box)) {
      const line = nested ? data.series.find(series => series.name === one.name) : undefined;
      const cells = line ? tiled(inside(line), tile) : [{ one, box: tile }];
      for (const cell of cells) {
        const w = Math.max(0, cell.box.width - 1.5);
        const h = Math.max(0, cell.box.height - 1.5);
        const { name, value } = cell.one;
        shapes.push({
          tag: 'rect',
          at: { x: n(cell.box.x), y: n(cell.box.y), width: n(w), height: n(h), rx: 2, fill: one.colour },
          tip: line ? `${one.name}\n${tip(name, value)}` : tip(name, value),
        });
        const ink = inkOn(one.colour);
        if (w > 26 && h > 13) {
          shapes.push(text(cell.box.x + 4, cell.box.y + 10, shortened(name, w - 8, SIZE), { colour: ink }));
        }
        if (w > 26 && h > 24) {
          shapes.push(
            text(cell.box.x + 4, cell.box.y + 20, shortened(amount(data, value), w - 8, SIZE), {
              colour: ink,
              bold: true,
            }),
          );
        }
      }
    }
    return shapes;
  }
  if (data.kind === 'funnel' || data.kind === 'pyramid') {
    const isFunnel = data.kind === 'funnel';
    const wide = box.width * 0.55;
    const most = Math.max(...parts.map(one => one.value));
    let y = box.y;
    let sum = 0;
    parts.forEach((one, at) => {
      const next = parts[at + 1];
      const high = isFunnel ? box.height / parts.length : (one.value / total) * box.height;
      const [top, bottom] = isFunnel
        ? [(one.value / most) * wide, ((next?.value ?? one.value * 0.8) / most) * wide]
        : [(sum / total) * wide, ((sum + one.value) / total) * wide];
      sum += one.value;
      const middle = box.x + wide / 2;
      const end = y + Math.max(0.5, high - 1.5);
      shapes.push(
        path(
          `M${n(middle - top / 2)} ${n(y)}H${n(middle + top / 2)}L${n(middle + bottom / 2)} ${n(end)}H${n(middle - bottom / 2)}Z`,
          { fill: one.colour },
          tip(one.name, one.value, isFunnel ? most : total),
        ),
      );
      if (high >= 9) {
        const said = `${one.name}  ${amount(data, one.value)}`;
        const from = middle + (top + bottom) / 4;
        shapes.push(
          line(from + 3, y + high / 2, box.x + wide + 6, y + high / 2, GRID),
          text(box.x + wide + 10, y + high / 2 + 2.8, shortened(said, box.width - wide - 12, SIZE), { colour: INK }),
        );
      }
      y += high;
    });
    return shapes;
  }
  const middle: At = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  /* where a pie is told what each part is outside of it, there is room for that */
  const outer = Math.max(8, Math.min(box.width, box.height) / 2 - (data.labels ? 12 : 2));
  const inner = data.kind === 'doughnut' ? outer * 0.62 : data.kind === 'sunburst' ? outer * 0.3 : 0;
  const split = nested ? inner + (outer - inner) * 0.5 : outer;
  let from = 0;
  for (const one of parts) {
    const to = from + one.value / total;
    const slice = { fill: one.colour, stroke: PAPER, 'stroke-width': 1.5, 'stroke-linejoin': 'round' };
    shapes.push(path(ringPart(middle, from, to, split, inner), slice, tip(one.name, one.value)));
    const line = nested ? data.series.find(series => series.name === one.name) : undefined;
    let at = from;
    for (const cell of line ? inside(line) : []) {
      const end = at + cell.value / total;
      shapes.push(
        path(
          ringPart(middle, at, end, outer, split),
          { ...slice, 'fill-opacity': 0.65 },
          `${one.name}\n${tip(cell.name, cell.value)}`,
        ),
      );
      at = end;
    }
    if (data.labels && one.value / total > 0.03 && !nested) {
      const turn = ((from + to) / 2) * 2 * Math.PI;
      const [x, y] = [middle.x + Math.sin(turn) * (outer + 7), middle.y - Math.cos(turn) * (outer + 7)];
      const anchor = Math.abs(Math.sin(turn)) < 0.25 ? 'middle' : Math.sin(turn) > 0 ? 'start' : 'end';
      shapes.push(text(x, y + 2.8, share(one.value, total), { colour: INK, anchor }));
    }
    from = to;
  }
  if (data.kind === 'doughnut' && inner > 16) {
    const said = amount(data, total);
    const size = Math.min(16, (inner * 1.5) / Math.max(1, textWidth(said, 1, true)));
    shapes.push(
      text(middle.x, middle.y + size * 0.3, said, { size: n(size), colour: INK, anchor: 'middle', bold: true }),
      ...(size > 10 ? [text(middle.x, middle.y + size * 0.3 + 10, 'Total', { anchor: 'middle', size: 7.5 })] : []),
    );
  }
  return shapes;
}

/* ---- a radar, and one value on a dial ----------------------------------------------------------------------------------- */

function asRadar(data: ChartData, width: number, height: number): Shape[] {
  const names = data.series.map((one, at) => [one.name, one.colour ?? colourAt(data, at)] as const);
  const { shapes, box } = framed(data, width, height, data.series.length > 1 ? names : []);
  const values = data.series.flatMap(one => one.points.flatMap(point => numbersOf(one, point)));
  const count = data.categories.length;
  if (count < 3 || !values.length) {
    return [
      ...shapes,
      ...nothing(
        box,
        data.message ?? (values.length ? 'A radar needs three categories at least.' : 'There is no data to show.'),
      ),
    ];
  }
  const scale = scaleOf(values, {
    zero: true,
    ...(data.min === undefined ? {} : { min: data.min }),
    ...(data.max === undefined ? {} : { max: data.max }),
    steps: 4,
  });
  const middle: At = { x: box.x + box.width / 2, y: box.y + box.height / 2 + 2 };
  const r = Math.max(10, Math.min(box.width / 2 - 34, box.height / 2 - 13));
  const on = (at: number, part: number): At => {
    const turn = (at / count) * 2 * Math.PI;
    return { x: middle.x + Math.sin(turn) * r * part, y: middle.y - Math.cos(turn) * r * part };
  };
  const web = (part: (at: number) => number): string =>
    `${data.categories.map((_, at) => `${at ? 'L' : 'M'}${n(on(at, part(at)).x)} ${n(on(at, part(at)).y)}`).join('')}Z`;
  const partOf = (value: number): number =>
    Math.min(1, Math.max(0, (value - scale.from) / (scale.to - scale.from || 1)));
  for (const tick of scale.ticks.slice(1)) {
    shapes.push(
      path(
        web(() => partOf(tick)),
        { fill: 'none', stroke: GRID, 'stroke-width': 0.75 },
      ),
    );
  }
  data.categories.forEach((name, at) => {
    const [end, label] = [on(at, 1), on(at, 1 + 8 / r)];
    const lean = label.x - middle.x;
    shapes.push(
      line(middle.x, middle.y, end.x, end.y, GRID),
      text(label.x, label.y + 2.8, shortened(name, 60, SIZE), {
        anchor: Math.abs(lean) < 8 ? 'middle' : lean > 0 ? 'start' : 'end',
      }),
    );
  });
  data.series.forEach((one, index) => {
    const colour = one.colour ?? colourAt(data, index);
    shapes.push(
      path(
        web(at => partOf(one.points[at]?.value ?? scale.from)),
        {
          fill: colour,
          'fill-opacity': 0.12,
          stroke: colour,
          'stroke-width': 1.6,
          'stroke-linejoin': 'round',
        },
      ),
    );
    one.points.forEach((point, at) => {
      if (point?.value !== undefined) {
        const place = on(at, partOf(point.value));
        shapes.push({
          tag: 'circle',
          at: { cx: n(place.x), cy: n(place.y), r: 2.6, fill: colour, stroke: PAPER, 'stroke-width': 1.2 },
          tip: `${data.categories[at] ?? ''}\n${data.series.length > 1 ? `${one.name}\n` : ''}${amount(data, point.value)}`,
        });
      }
    });
  });
  return shapes;
}

function asDial(data: ChartData, width: number, height: number): Shape[] {
  const { shapes, box } = framed(data, width, height, []);
  const value = data.series[0]?.points[0]?.value;
  if (value === undefined) {
    return [...shapes, ...nothing(box, data.message ?? 'There is no value to show.')];
  }
  const colour = data.series[0]?.colour ?? colourAt(data, 0);
  const scale = scaleOf([value], {
    zero: true,
    ...(data.min === undefined ? {} : { min: data.min }),
    ...(data.max === undefined ? {} : { max: data.max }),
    steps: 4,
  });
  const [low, high] = [data.min ?? scale.from, data.max ?? scale.to];
  const partOf = (one: number): number => Math.min(1, Math.max(0, (one - low) / (high - low || 1)));
  const said = `${amount(data, value)}${data.unit ? ` ${data.unit}` : ''}`;
  const within = data.ranges?.find(range => value >= range.from && value <= range.to);
  const tip =
    `${data.title || (data.series[0]?.name ?? '')}\n${said}${within?.label ? `\n${within.label}` : ''}`.trim();
  if (data.kind === 'thermometer') {
    const tall = box.height > box.width;
    const thick = Math.min(16, (tall ? box.width : box.height) / 3);
    const long = tall ? box.height - 14 : box.width - 8;
    const at = tall
      ? { x: box.x + box.width / 2 - thick, y: box.y + 4 }
      : { x: box.x + 4, y: box.y + box.height / 2 - thick / 2 };
    const piece = (from: number, to: number, deep: number, inset: number): Box =>
      tall
        ? { x: at.x + inset, y: at.y + long * (1 - to), width: deep, height: long * (to - from) }
        : { x: at.x + long * from, y: at.y + inset, width: long * (to - from), height: deep };
    const rect = (piece: Box, fill: string, more: Shape['at'] = {}, tipped?: string): Shape => ({
      tag: 'rect',
      at: { x: n(piece.x), y: n(piece.y), width: n(piece.width), height: n(piece.height), rx: 2, fill, ...more },
      ...(tipped === undefined ? {} : { tip: tipped }),
    });
    shapes.push(rect(piece(0, 1, thick, 0), '#eef0f4'));
    for (const range of data.ranges ?? []) {
      shapes.push(
        rect(piece(partOf(range.from), partOf(range.to), thick, 0), range.colour ?? GRID, { 'fill-opacity': 0.35 }),
      );
    }
    shapes.push(rect(piece(0, partOf(value), thick * 0.5, thick * 0.25), colour, {}, tip));
    for (const tick of scale.ticks.filter(one => one >= low && one <= high)) {
      const along = partOf(tick) * long;
      shapes.push(
        tall
          ? text(at.x + thick + 5, at.y + long - along + 2.8, amount(data, tick))
          : text(at.x + along, at.y + thick + 11, amount(data, tick), {
              anchor: along < 8 ? 'start' : along > long - 8 ? 'end' : 'middle',
            }),
      );
    }
    shapes.push(
      tall
        ? text(box.x + box.width / 2, box.y + box.height, said, { size: 10, colour: INK, anchor: 'middle', bold: true })
        : text(at.x, at.y - 6, said, { size: 12, colour: INK, bold: true }),
    );
    return shapes;
  }
  /* a dial of three quarters of a turn, or a half where it is low */
  const half = box.width > box.height * 1.4;
  const span = half ? 0.5 : 0.75;
  const outer = Math.max(
    12,
    half ? Math.min(box.width / 2 - 6, box.height - 18) : Math.min(box.width, box.height) / 2 - 2,
  );
  const middle: At = { x: box.x + box.width / 2, y: half ? box.y + outer + 2 : box.y + box.height / 2 + outer * 0.1 };
  const inner = outer * 0.76;
  const turnOf = (part: number): number => -span / 2 + part * span;
  shapes.push(path(ringPart(middle, turnOf(0), turnOf(1), outer, inner), { fill: '#e9ebf0' }));
  for (const range of data.ranges ?? []) {
    const [from, to] = [partOf(range.from), partOf(range.to)];
    if (to > from) {
      shapes.push(
        path(
          ringPart(middle, turnOf(from), turnOf(to), inner - 1.5, inner - 5),
          { fill: range.colour ?? GRID, stroke: PAPER, 'stroke-width': 0.75 },
          `${range.label ?? 'Range'}\n${amount(data, range.from)} to ${amount(data, range.to)}`,
        ),
      );
    }
  }
  if (partOf(value) > 0) {
    shapes.push(path(ringPart(middle, turnOf(0), turnOf(partOf(value)), outer, inner), { fill: colour }, tip));
  }
  const size = Math.min(22, (inner * 1.35) / Math.max(1, textWidth(said, 1, true)));
  shapes.push({
    ...text(middle.x, middle.y + (half ? 0 : size * 0.3), said, {
      size: n(size),
      colour: INK,
      anchor: 'middle',
      bold: true,
    }),
    tip,
  });
  const foot = (part: number): At => ({
    x: middle.x + Math.sin(turnOf(part) * 2 * Math.PI) * ((outer + inner) / 2),
    y: middle.y - Math.cos(turnOf(part) * 2 * Math.PI) * ((outer + inner) / 2),
  });
  for (const [part, one] of [
    [0, low],
    [1, high],
  ] as const) {
    shapes.push(text(foot(part).x, foot(part).y + 11, amount(data, one), { anchor: 'middle', size: 7.5 }));
  }
  return shapes;
}

/** The shapes a chart is drawn with, in a box of so many points. */
export function drawn(data: ChartData, width: number, height: number): Shape[] {
  if (width < 24 || height < 24) {
    return [];
  }
  if (data.kind === 'radar') {
    return asRadar(data, width, height);
  }
  switch (kindSaid(data.kind).form) {
    case 'categories':
      return overCategories(data, width, height);
    case 'plane':
      return overPlane(data, width, height);
    case 'parts':
      return asParts(data, width, height);
    case 'dial':
      return asDial(data, width, height);
  }
}
/** What a chart shows as rows, for the agent and for who reads rather than looks: a line for each category or point. */
export function rowsSaid(data: ChartData, most = 60): string[] {
  const form = kindSaid(data.kind).form;
  const said = (point: ChartPoint | undefined): string =>
    point
      ? (['value', 'size', 'low', 'high', 'open', 'close', 'start', 'end'] as const)
          .filter(slot => point[slot] !== undefined)
          .map(slot => {
            const value = point[slot] ?? 0;
            const text = data.dates && (slot === 'start' || slot === 'end') ? across(data, value) : amount(data, value);
            return slot === 'value' ? text : `${slot} ${text}`;
          })
          .join(', ')
      : 'nothing';
  const lines =
    form === 'plane'
      ? data.series.flatMap(one =>
          one.points.map(point => `${one.name}: ${across(data, point?.x ?? 0)}: ${said(point)}`),
        )
      : form === 'dial'
        ? [said(data.series[0]?.points[0])]
        : data.categories.map(
            (name, at) =>
              `${name}: ${data.series.map(one => `${data.series.length > 1 ? `${one.name} ` : ''}${said(one.points[at])}`).join('; ')}`,
          );
  return lines.length > most ? [...lines.slice(0, most), `and ${lines.length - most} more`] : lines;
}
