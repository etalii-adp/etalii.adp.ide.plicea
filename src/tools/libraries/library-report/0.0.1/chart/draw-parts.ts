/* Draws the charts that stand on a plane of two values, and those that show the parts of a whole. */
import { type ChartData, type ChartLine, colourAt, partsIn } from './data';
import {
  AXIS,
  type At,
  type Box,
  GRID,
  INK,
  PAPER,
  SIZE,
  type Shape,
  across,
  amount,
  framed,
  line,
  n,
  nothing,
  path,
  text,
  through,
} from './frame';
import { type Scale, scaleOf, timeOf } from './scale';
import { shortened, textWidth } from '../layout/text';

/* ---- over two number lines ------------------------------------------------------------------------------------------- */

/* The shapes of a chart whose points have a number or a date on both axes, with its grid, its axes and its legend. */
export function overPlane(data: ChartData, width: number, height: number): Shape[] {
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
export function ringPart(at: At, from: number, to: number, outer: number, inner: number): string {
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

/* Draws a chart whose values are the parts of a whole. */
export function asParts(data: ChartData, width: number, height: number): Shape[] {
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
