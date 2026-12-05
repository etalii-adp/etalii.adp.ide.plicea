/* The geometry of a drawing: plain functions that know no page. What a stroke is drawn as (the smooth curve through
   its points, the outline of a brush from its widths, its dash pattern), the box around what a drawing holds, and the
   view that shows all of it. A place is in the units of the drawing, counted as the file counts it. */
import type { DeepReadonly } from '../../../ide/types';
import type { PlaneView } from '../../../ide/zoom';
import {
  DEFAULTS,
  WIDTH_RANGE,
  type ScribblesDash,
  type ScribblesObject,
  type ScribblesPen,
  type ScribblesStroke,
} from './tools-document';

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
  if (count < 1) return '';
  let path = `M${at(points[0], points[1])}`;
  if (count === 1) return `${path}L${at(points[0], points[1])}`;
  for (let i = 1; i < count - 1; i++) {
    const [x, y, nextX, nextY] = [points[2 * i], points[2 * i + 1], points[2 * i + 2], points[2 * i + 3]];
    path += `Q${at(x, y)} ${at((x + nextX) / 2, (y + nextY) / 2)}`;
  }
  return `${path}L${at(points[2 * count - 2], points[2 * count - 1])}`;
}

/* a side of an outline as a smooth curve that goes on from where the path is */
function side(places: readonly [number, number][]): string {
  let path = '';
  for (let i = 1; i < places.length - 1; i++) {
    const [[x, y], [nextX, nextY]] = [places[i], places[i + 1]];
    path += `Q${at(x, y)} ${at((x + nextX) / 2, (y + nextY) / 2)}`;
  }
  const [x, y] = places[places.length - 1];
  return `${path}L${at(x, y)}`;
}

/* a number as the file holds a place, a size and a point: a tenth at most, and never less than nothing as nothing */
export const tenth = (value: number): number => Math.round(value * 10) / 10 || 0;

/* how far a place may lie from the line that is kept: half a pixel at the zoom a stroke is drawn at */
export const toleranceAt = (zoom: number): number => 0.5 / zoom;
/* how far a place lies from the line between two others, and from the one place where the two are one */
function off(x: number, y: number, fromX: number, fromY: number, toX: number, toY: number): number {
  const [dx, dy] = [toX - fromX, toY - fromY];
  const long = dx * dx + dy * dy;
  if (!long) return Math.hypot(x - fromX, y - fromY);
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
    if (before === undefined || points[2 * before] !== points[2 * i] || points[2 * before + 1] !== points[2 * i + 1])
      places.push(i);
  }
  if (places.length < 3) return places;
  const keeps = new Uint8Array(places.length);
  keeps[0] = keeps[places.length - 1] = 1;
  const left: [number, number][] = [[0, places.length - 1]];
  while (left.length) {
    const [from, to] = left.pop()!;
    const [a, b] = [places[from], places[to]];
    let [furthest, at] = [tolerance, -1];
    for (let i = from + 1; i < to; i++) {
      const place = places[i];
      const far = off(
        points[2 * place],
        points[2 * place + 1],
        points[2 * a],
        points[2 * a + 1],
        points[2 * b],
        points[2 * b + 1],
      );
      if (far > furthest) [furthest, at] = [far, i];
    }
    if (at < 0) continue;
    keeps[at] = 1;
    left.push([from, at], [at, to]);
  }
  return places.filter((_, i) => keeps[i]);
}
/* the places of a pointer made fewer, as kept says */
export const simplified = (points: readonly number[], tolerance: number): number[] =>
  kept(points, tolerance).flatMap(place => [points[2 * place], points[2 * place + 1]]);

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
  const at = (place: number): [number, number] => [points[2 * places[place]], points[2 * places[place] + 1]];
  const wide = (place: number): number => widths?.[places[place]] ?? 1;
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
    left = Math.min(left, points[i]);
    top = Math.min(top, points[i + 1]);
  }
  const [x, y] = [tenth(left), tenth(top)];
  const counted = points.map((value, i) => Math.max(0, tenth(value - (i % 2 ? y : x))));
  let [width, height] = [0, 0];
  for (let i = 0; i < counted.length; i += 2) {
    width = Math.max(width, counted[i]);
    height = Math.max(height, counted[i + 1]);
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
  if (count < 2 || times.length !== count) return Array.from({ length: count }, () => 1);
  const [least, most] = WIDTH_RANGE;
  const widths: number[] = [];
  for (let i = 1; i < count; i++) {
    const took = times[i] - times[i - 1];
    const before = widths[widths.length - 1];
    /* two places at one moment say nothing of how fast */
    if (!(took > 0)) {
      widths.push(before ?? 1);
      continue;
    }
    const fast = (Math.hypot(points[2 * i] - points[2 * i - 2], points[2 * i + 1] - points[2 * i - 1]) * zoom) / took;
    const wide = Math.max(least, Math.min(most, AT_REST - ((AT_REST - least) * fast) / FASTEST));
    widths.push(before === undefined ? wide : (before + wide) / 2);
  }
  /* the first place is as wide as the line that leaves it */
  return [widths[0], ...widths].map(width => Math.max(least, Math.min(most, tenth(width))));
}

/* The outline of a brush, as the path of an SVG that is filled: at each point the line is as wide as the size times
   the width of that point, with round ends. A brush without widths is as wide as its size throughout. */
export function brushOutline(points: readonly number[], widths: readonly number[] | undefined, size: number): string {
  const count = points.length / 2;
  if (count < 1) return '';
  const half = (i: number): number => ((widths?.[i] ?? 1) * size) / 2;
  if (count === 1) {
    const [x, y, r] = [points[0], points[1], half(0)];
    return `M${at(x - r, y)}A${said(r)} ${said(r)} 0 1 0 ${at(x + r, y)}A${said(r)} ${said(r)} 0 1 0 ${at(x - r, y)}Z`;
  }
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  /* the direction the line goes in at a point: from the point before it to the one after it; where those are one
     place, the direction it had */
  let [alongX, alongY] = [1, 0];
  for (let i = 0; i < count; i++) {
    const [before, after] = [Math.max(0, i - 1), Math.min(count - 1, i + 1)];
    const [dx, dy] = [points[2 * after] - points[2 * before], points[2 * after + 1] - points[2 * before + 1]];
    const length = Math.hypot(dx, dy);
    if (length > 0) [alongX, alongY] = [dx / length, dy / length];
    const [x, y, r] = [points[2 * i], points[2 * i + 1], half(i)];
    left.push([x - alongY * r, y + alongX * r]);
    right.push([x + alongY * r, y - alongX * r]);
  }
  const [first, last] = [half(0), half(count - 1)];
  const back = [...right].reverse();
  return (
    `M${at(...left[0])}${side(left)}` +
    `A${said(last)} ${said(last)} 0 0 0 ${at(...back[0])}${side(back)}` +
    `A${said(first)} ${said(first)} 0 0 0 ${at(...left[0])}Z`
  );
}

/* the box around a box that is turned about its middle, in degrees clockwise */
function turned(box: Box, rotation: number): Box {
  if (!rotation) return box;
  const angle = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const [width, height] = [box.width * cos + box.height * sin, box.width * sin + box.height * cos];
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}
/* how far the line of an object reaches beyond its box */
const reach = (object: DeepReadonly<ScribblesObject>): number =>
  object.type === 'text'
    ? 0
    : ((object.size ?? 2) *
        (object.type === 'stroke' ? PEN_LOOKS[object.pen ?? 'pen'].times * Math.max(1, ...(object.widths ?? [])) : 1)) /
      2;

/* the box an object takes on the surface, with its line and as it is turned */
export function boxOf(object: DeepReadonly<ScribblesObject>): Box {
  const beyond = reach(object);
  let box: Box;
  if (object.type === 'line') {
    const [x, y] = [Math.min(object.from.x, object.to.x), Math.min(object.from.y, object.to.y)];
    box = { x, y, width: Math.max(object.from.x, object.to.x) - x, height: Math.max(object.from.y, object.to.y) - y };
  } else
    box = turned(
      { x: object.x, y: object.y, width: object.width ?? 0, height: object.height ?? 0 },
      object.rotation ?? 0,
    );
  return { x: box.x - beyond, y: box.y - beyond, width: box.width + 2 * beyond, height: box.height + 2 * beyond };
}
/* the box around everything a drawing holds; none for a drawing that holds nothing */
export function boundsOf(objects: readonly DeepReadonly<ScribblesObject>[]): Box | undefined {
  if (!objects.length) return undefined;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const object of objects) {
    const box = boxOf(object);
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/* The view that has a box in sight, in the middle of a room of a size and a margin away from its edges: no closer
   than 100%, and no further than the limits say. A drawing that holds nothing shows at 100%, from its origin. */
export function fitted(
  bounds: Box | undefined,
  room: { width: number; height: number },
  limits: { least: number; most: number },
  margin = 32,
): PlaneView {
  if (!bounds) return { x: 0, y: 0, k: 1 };
  const [wide, high] = [Math.max(1, room.width - 2 * margin), Math.max(1, room.height - 2 * margin)];
  const k = Math.max(
    limits.least,
    Math.min(1, limits.most, wide / Math.max(bounds.width, 1), high / Math.max(bounds.height, 1)),
  );
  return {
    k,
    x: room.width / 2 - (bounds.x + bounds.width / 2) * k,
    y: room.height / 2 - (bounds.y + bounds.height / 2) * k,
  };
}

/* the objects of a drawing from the one that lies under all to the one that lies over all: by their order, and of two
   that have the same by their id */
export const stacked = <T extends { order: number; id: string }>(objects: readonly T[]): T[] =>
  [...objects].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/* How far a place of the surface lies from the line of a stroke, less half the width the stroke has there: nothing
   or less where the place is on what is drawn of it. The place is taken to where the stroke lies before it is
   turned. A brush is as wide as it is at the wider of the two places a part of its line lies between. */
function beside(stroke: DeepReadonly<ScribblesStroke>, x: number, y: number): number {
  let [px, py] = [x - stroke.x, y - stroke.y];
  if (stroke.rotation) {
    const [midX, midY] = [stroke.width / 2, stroke.height / 2];
    const angle = (-stroke.rotation * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    [px, py] = [midX + (px - midX) * cos - (py - midY) * sin, midY + (px - midX) * sin + (py - midY) * cos];
  }
  const { points, widths } = stroke;
  const half = ((stroke.size ?? DEFAULTS.size) * PEN_LOOKS[stroke.pen ?? DEFAULTS.pen].times) / 2;
  const wide = (at: number): number => (widths ? (widths[at] ?? 1) : 1);
  if (points.length < 4) return Math.hypot(px - points[0], py - points[1]) - half * wide(0);
  let nearest = Infinity;
  for (let i = 0; i + 3 < points.length; i += 2) {
    const far = off(px, py, points[i], points[i + 1], points[i + 2], points[i + 3]);
    nearest = Math.min(nearest, far - half * Math.max(wide(i / 2), wide(i / 2 + 1)));
  }
  return nearest;
}
/* What is under a place of the surface: the stroke whose line is there or no further off than slack, the one that
   lies over the others first. An object of a type that is not drawn yet is under nothing. */
export function under<T extends DeepReadonly<ScribblesObject>>(
  objects: readonly T[],
  x: number,
  y: number,
  slack: number,
): T | undefined {
  const over = stacked(objects).reverse();
  return over.find(object => {
    if (object.type !== 'stroke') return false;
    const box = boxOf(object);
    if (x < box.x - slack || y < box.y - slack || x > box.x + box.width + slack || y > box.y + box.height + slack)
      return false;
    return beside(object, x, y) <= slack;
  });
}
