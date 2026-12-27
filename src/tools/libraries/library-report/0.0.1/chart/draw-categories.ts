/* Draws the charts that stand on categories: columns, bars, lines, areas and what is made of them. */
import { type ChartData, type ChartLine, colourAt } from './data';
import {
  AXIS,
  type Box,
  GRID,
  INK,
  PAPER,
  SIZE,
  type Shape,
  across,
  amount,
  bar,
  framed,
  line,
  n,
  nothing,
  numbersOf,
  path,
  stacked,
  stretches,
  text,
  through,
  wayOf,
} from './frame';
import { isFull, isLying, isStacked, plainOf } from './kinds';
import { type Scale, scaleOf, timeOf } from './scale';
import { shortened, textWidth } from '../layout/text';

/* Draws a chart whose values stand on categories. */
export function overCategories(data: ChartData, width: number, height: number): Shape[] {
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
