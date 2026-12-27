/* A chart as the shapes it is drawn with, on the white of a report's page (client/chart.tsx draws them): thin marks on
   a quiet grid, its amounts from a baseline, a legend where there is more than one series, and what each mark says when
   the pointer is on it. Every kind (kinds.ts) is drawn from the same data (data.ts), in points, so that a chart is the
   same on a page, in the designer and on a card. */
import { type ChartData, type ChartPoint, colourAt } from './data';
import {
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
  numbersOf,
  path,
  text,
} from './frame';
import { scaleOf } from './scale';
import { shortened, textWidth } from '../layout/text';
import { asParts, overPlane, ringPart } from './draw-parts';
import { kindSaid } from './kinds';
import { overCategories } from './draw-categories';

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
