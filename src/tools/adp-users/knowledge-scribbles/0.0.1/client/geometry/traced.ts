/* The path of a stroke: smoothed, simplified, and as wide as the pen was fast. */
import { type ScribblesDash, type ScribblesPen, WIDTH_RANGE } from '../../document';
import { nth, present } from '../../../../../../core/platform/present';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/* How a pen draws (research R7): how many times the size its line is wide, how far it is seen through, how its ends
   are, and whether it is a filled outline whose width follows the widths of its points. */
export interface PenLook {
  times: number;
  opacity: number;
  ends: 'round' | 'butt';
  outline?: true;
}
export const PEN_LOOKS: Record<ScribblesPen, PenLook> = {
  pen: { times: 1, opacity: 1, ends: 'round' },
  pencil: { times: 0.6, opacity: 0.7, ends: 'round' },
  brush: { times: 1, opacity: 1, ends: 'round', outline: true },
  marker: { times: 2.5, opacity: 1, ends: 'round' },
  highlighter: { times: 4, opacity: 0.35, ends: 'butt' },
};

/* The dash pattern of a stroke type as multiples of the width that is drawn: what is drawn, what is left out, and so
   on. A round end adds half the width on either side of what is drawn, so a dot is drawn as nothing between two round
   ends; with flat ends a dot is as long as it is wide. */
const DASHES: Record<'round' | 'butt', Record<ScribblesDash, readonly number[]>> = {
  round: { solid: [], dashed: [2, 3], dotted: [0, 2], 'dash-dot': [2, 3, 0, 3] },
  butt: { solid: [], dashed: [3, 2], dotted: [1, 1], 'dash-dot': [3, 2, 1, 2] },
};
export const dashesOf = (dash: ScribblesDash, width: number, ends: 'round' | 'butt'): string | undefined =>
  dash === 'solid' ? undefined : DASHES[ends][dash].map(times => said(times * width)).join(' ');

/* a number as a path says it: two decimals at most, in its shortest form */
export const said = (value: number): string => String(Math.round(value * 100) / 100);
const at = (x: number, y: number): string => `${said(x)} ${said(y)}`;

/* The smooth curve through the points of a stroke, as the path of an SVG: from the first point to the last, bending at
   each point between them towards the middle of it and the next. One point is a line of no length, which round ends
   draw as a dot. */
export function smoothPath(points: readonly number[]): string {
  const count = points.length / 2;
  if (count < 1) {
    return '';
  }
  let path = `M${at(nth(points, 0), nth(points, 1))}`;
  if (count === 1) {
    return `${path}L${at(nth(points, 0), nth(points, 1))}`;
  }
  for (let i = 1; i < count - 1; i++) {
    const [x, y, nextX, nextY] = [
      nth(points, 2 * i),
      nth(points, 2 * i + 1),
      nth(points, 2 * i + 2),
      nth(points, 2 * i + 3),
    ];
    path += `Q${at(x, y)} ${at((x + nextX) / 2, (y + nextY) / 2)}`;
  }
  return `${path}L${at(nth(points, 2 * count - 2), nth(points, 2 * count - 1))}`;
}

/* a side of an outline as a smooth curve that goes on from where the path is */
function side(places: ReadonlyArray<[number, number]>): string {
  let path = '';
  for (let i = 1; i < places.length - 1; i++) {
    const [[x, y], [nextX, nextY]] = [nth(places, i), nth(places, i + 1)];
    path += `Q${at(x, y)} ${at((x + nextX) / 2, (y + nextY) / 2)}`;
  }
  const [x, y] = nth(places, places.length - 1);
  return `${path}L${at(x, y)}`;
}

/* a number as the file holds a place, a size and a point: a tenth at most, and never less than nothing as nothing */
export const tenth = (value: number): number => Math.round(value * 10) / 10 || 0;

/* how far a place may lie from the line that is kept: half a pixel at the zoom a stroke is drawn at */
export const toleranceAt = (zoom: number): number => 0.5 / zoom;
/* how far a place lies from the line between two others, and from the one place where the two are one */
export function off(x: number, y: number, fromX: number, fromY: number, toX: number, toY: number): number {
  const [dx, dy] = [toX - fromX, toY - fromY];
  const long = dx * dx + dy * dy;
  if (!long) {
    return Math.hypot(x - fromX, y - fromY);
  }
  const along = Math.max(0, Math.min(1, ((x - fromX) * dx + (y - fromY) * dy) / long));
  return Math.hypot(x - fromX - along * dx, y - fromY - along * dy);
}
/* The places of a pointer that are kept, by where they are among them (Ramer, Douglas and Peucker): the first and
   the last, and between two that are kept the one that lies furthest from the line between them, where that is
   further than the tolerance, and so on between those. A place the pointer stayed at is one place. It asks itself
   nothing: a line of very many places is worked through as a list of what is left to look at. */
export function kept(points: readonly number[], tolerance: number): number[] {
  const places: number[] = [];
  for (let i = 0; i < points.length / 2; i++) {
    const before = places[places.length - 1];
    if (before === undefined || points[2 * before] !== points[2 * i] || points[2 * before + 1] !== points[2 * i + 1]) {
      places.push(i);
    }
  }
  if (places.length < 3) {
    return places;
  }
  const keeps = new Uint8Array(places.length);
  keeps[0] = keeps[places.length - 1] = 1;
  const left: Array<[number, number]> = [[0, places.length - 1]];
  while (left.length) {
    const [from, to] = present(left.pop(), 'left.pop()');
    const [a, b] = [nth(places, from), nth(places, to)];
    let [furthest, at] = [tolerance, -1];
    for (let i = from + 1; i < to; i++) {
      const place = nth(places, i);
      const far = off(
        nth(points, 2 * place),
        nth(points, 2 * place + 1),
        nth(points, 2 * a),
        nth(points, 2 * a + 1),
        nth(points, 2 * b),
        nth(points, 2 * b + 1),
      );
      if (far > furthest) {
        [furthest, at] = [far, i];
      }
    }
    if (at < 0) {
      continue;
    }
    keeps[at] = 1;
    left.push([from, at], [at, to]);
  }
  return places.filter((_, i) => keeps[i]);
}
/* the places of a pointer made fewer, as kept says */
export const simplified = (points: readonly number[], tolerance: number): number[] =>
  kept(points, tolerance).flatMap(place => [nth(points, 2 * place), nth(points, 2 * place + 1)]);

/* A stroke as it is kept, so that it stays as it was drawn: the places kept says, and beside each of them at which
   the curve that is drawn through them (smoothPath) would leave the line of the pointer by more than the tolerance,
   a place close before it and one close after it on that line, so that the curve turns there as sharply as the
   pointer did. A line that turns gently gets none. widths, where a brush drew, has the width at each place of the
   pointer; the answer has it at each place that is kept, and beside a turn in proportion to how far it is. */
export function traced(
  points: readonly number[],
  tolerance: number,
  widths?: readonly number[],
): { points: number[]; widths?: number[] } {
  const places = kept(points, tolerance);
  const count = places.length;
  const at = (place: number): [number, number] => [
    nth(points, 2 * nth(places, place)),
    nth(points, 2 * nth(places, place) + 1),
  ];
  const wide = (place: number): number => widths?.[nth(places, place)] ?? 1;
  const out: number[] = [];
  const outWide: number[] = [];
  const put = (x: number, y: number, width: number): void => {
    out.push(x, y);
    outWide.push(width);
  };
  for (let i = 0; i < count; i++) {
    const [x, y] = at(i);
    if (i === 0 || i === count - 1) {
      put(x, y, wide(i));
      continue;
    }
    const [[fromX, fromY], [toX, toY]] = [at(i - 1), at(i + 1)];
    const [before, after] = [Math.hypot(x - fromX, y - fromY), Math.hypot(toX - x, toY - y)];
    /* where the curve passes this place: halfway from where its part begins, the first place or the middle of the
       line before, to the middle of the line after, bent towards the place */
    const [startX, startY] = i === 1 ? [fromX, fromY] : [(fromX + x) / 2, (fromY + y) / 2];
    const [passX, passY] = [0.25 * startX + 0.5 * x + 0.125 * (x + toX), 0.25 * startY + 0.5 * y + 0.125 * (y + toY)];
    const leaves = Math.min(off(passX, passY, fromX, fromY, x, y), off(passX, passY, x, y, toX, toY));
    if (!(leaves > tolerance)) {
      put(x, y, wide(i));
      continue;
    }
    const [inX, inY, outX, outY] = [(x - fromX) / before, (y - fromY) / before, (toX - x) / after, (toY - y) / after];
    const turn = Math.hypot(outX - inX, outY - inY);
    const near = Math.min(before / 2, after / 2, (4 * tolerance) / turn);
    put(x - near * inX, y - near * inY, wide(i) + ((wide(i - 1) - wide(i)) * near) / before);
    put(x, y, wide(i));
    put(x + near * outX, y + near * outY, wide(i) + ((wide(i + 1) - wide(i)) * near) / after);
  }
  return widths ? { points: out, widths: outWide } : { points: out };
}

/* The smallest box around places of the surface, and the places counted from its top left corner, as the file holds a
   stroke: each a tenth at most, none less than nothing and none beyond the box. */
export function boxed(points: readonly number[]): Box & { points: number[] } {
  let [left, top] = [Infinity, Infinity];
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, nth(points, i));
    top = Math.min(top, nth(points, i + 1));
  }
  const [x, y] = [tenth(left), tenth(top)];
  const counted = points.map((value, i) => Math.max(0, tenth(value - (i % 2 ? y : x))));
  let [width, height] = [0, 0];
  for (let i = 0; i < counted.length; i += 2) {
    width = Math.max(width, nth(counted, i));
    height = Math.max(height, nth(counted, i + 1));
  }
  return { x, y, width, height, points: counted };
}

/* how wide a brush is where it rests, as a part of its size, and how fast it is at its narrowest, in pixels of the
   screen a millisecond */
const AT_REST = 1.6;
const FASTEST = 1.5;
/* The width of a brush at each of its places, as a part of its size: wide where it was drawn slowly and narrow where
   it was drawn fast, as a brush that is pressed and one that is swept, and never another width at once. times is
   when the pointer was at each place, in milliseconds; how fast is counted on the screen, so at the zoom. A dot, and
   a line nobody timed, are as wide as the size. */
export function widthsOf(points: readonly number[], times: readonly number[], zoom: number): number[] {
  const count = points.length / 2;
  if (count < 2 || times.length !== count) {
    return Array.from({ length: count }, () => 1);
  }
  const [least, most] = WIDTH_RANGE;
  const widths: number[] = [];
  for (let i = 1; i < count; i++) {
    const took = nth(times, i) - nth(times, i - 1);
    const before = widths[widths.length - 1];
    /* two places at one moment say nothing of how fast */
    if (!(took > 0)) {
      widths.push(before ?? 1);
      continue;
    }
    const fast =
      (Math.hypot(nth(points, 2 * i) - nth(points, 2 * i - 2), nth(points, 2 * i + 1) - nth(points, 2 * i - 1)) *
        zoom) /
      took;
    const wide = Math.max(least, Math.min(most, AT_REST - ((AT_REST - least) * fast) / FASTEST));
    widths.push(before === undefined ? wide : (before + wide) / 2);
  }
  /* the first place is as wide as the line that leaves it */
  return [nth(widths, 0), ...widths].map(width => Math.max(least, Math.min(most, tenth(width))));
}

/* The outline of a brush, as the path of an SVG that is filled: at each point the line is as wide as the size times
   the width of that point, with round ends. A brush without widths is as wide as its size throughout. */
export function brushOutline(points: readonly number[], widths: readonly number[] | undefined, size: number): string {
  const count = points.length / 2;
  if (count < 1) {
    return '';
  }
  const half = (i: number): number => ((widths?.[i] ?? 1) * size) / 2;
  if (count === 1) {
    const [x, y, r] = [nth(points, 0), nth(points, 1), half(0)];
    return `M${at(x - r, y)}A${said(r)} ${said(r)} 0 1 0 ${at(x + r, y)}A${said(r)} ${said(r)} 0 1 0 ${at(x - r, y)}Z`;
  }
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  /* the direction the line goes in at a point: from the point before it to the one after it; where those are one
     place, the direction it had */
  let [alongX, alongY] = [1, 0];
  for (let i = 0; i < count; i++) {
    const [before, after] = [Math.max(0, i - 1), Math.min(count - 1, i + 1)];
    const [dx, dy] = [
      nth(points, 2 * after) - nth(points, 2 * before),
      nth(points, 2 * after + 1) - nth(points, 2 * before + 1),
    ];
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      [alongX, alongY] = [dx / length, dy / length];
    }
    const [x, y, r] = [nth(points, 2 * i), nth(points, 2 * i + 1), half(i)];
    left.push([x - alongY * r, y + alongX * r]);
    right.push([x + alongY * r, y - alongX * r]);
  }
  const [first, last] = [half(0), half(count - 1)];
  const back = [...right].reverse();
  return (
    `M${at(...nth(left, 0))}${side(left)}` +
    `A${said(last)} ${said(last)} 0 0 0 ${at(...nth(back, 0))}${side(back)}` +
    `A${said(first)} ${said(first)} 0 0 0 ${at(...nth(left, 0))}Z`
  );
}

/* the box around a box that is turned about its middle, in degrees clockwise */
export function turned(box: Box, rotation: number): Box {
  if (!rotation) {
    return box;
  }
  const angle = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const [width, height] = [box.width * cos + box.height * sin, box.width * sin + box.height * cos];
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}
