import {
  DEFAULTS,
  NO_FILL,
  WIDTH_RANGE,
  type ScribblesDash,
  type ScribblesEnd,
  type ScribblesLine,
  type ScribblesObject,
  type ScribblesPen,
  type ScribblesShape,
  type ScribblesStroke,
  type ScribblesText,
  type ScribblesWords,
} from '../document';
import { outlined, primitiveOf, type Side } from './primitives';
import { distanceTo, markOf, routed, type Route, type RouteEnd, type Vector } from './routes';
import type { DeepReadonly, PlaneView } from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';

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
  let path = `M${at(points[0], points[1])}`;
  if (count === 1) {
    return `${path}L${at(points[0], points[1])}`;
  }
  for (let i = 1; i < count - 1; i++) {
    const [x, y, nextX, nextY] = [points[2 * i], points[2 * i + 1], points[2 * i + 2], points[2 * i + 3]];
    path += `Q${at(x, y)} ${at((x + nextX) / 2, (y + nextY) / 2)}`;
  }
  return `${path}L${at(points[2 * count - 2], points[2 * count - 1])}`;
}

/* a side of an outline as a smooth curve that goes on from where the path is */
function side(places: ReadonlyArray<[number, number]>): string {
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
  if (count < 2 || times.length !== count) {
    return Array.from({ length: count }, () => 1);
  }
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
  if (count < 1) {
    return '';
  }
  const half = (i: number): number => ((widths?.[i] ?? 1) * size) / 2;
  if (count === 1) {
    const [x, y, r] = [points[0], points[1], half(0)];
    return `M${at(x - r, y)}A${said(r)} ${said(r)} 0 1 0 ${at(x + r, y)}A${said(r)} ${said(r)} 0 1 0 ${at(x - r, y)}Z`;
  }
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  /* the direction the line goes in at a point: from the point before it to the one after it; where those are one
     place, the direction it had */
  let [alongX, alongY] = [1, 0];
  for (let i = 0; i < count; i++) {
    const [before, after] = [Math.max(0, i - 1), Math.min(count - 1, i + 1)];
    const [dx, dy] = [points[2 * after] - points[2 * before], points[2 * after + 1] - points[2 * before + 1]];
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      [alongX, alongY] = [dx / length, dy / length];
    }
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
  if (!rotation) {
    return box;
  }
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

/* ---- anchor points and the ends of a line (research R11) -------------------------------------------------------- */

/* the objects of a drawing by their id: what an end of a line names is looked up in it */
export interface Among {
  get: (id: string) => DeepReadonly<ScribblesObject> | undefined;
}
export const amongOf = (objects: ReadonlyArray<DeepReadonly<ScribblesObject>>): Among =>
  new Map(objects.map(object => [object.id, object]));
/* some objects as they are meanwhile, over the drawing they are of: an object is the one of them where it is one */
export const overlaid = (meanwhile: Among, drawing: Among): Among => ({
  get: id => meanwhile.get(id) ?? drawing.get(id),
});

/* an anchor point of a shape on the surface: its id, where it is, and the direction a line leaves it in */
export interface AnchorAt {
  id: string;
  x: number;
  y: number;
  leaves: Vector;
}
const WAYS: Readonly<Record<Side, Vector>> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
const exact = (value: number): number => Math.round(value * 1e6) / 1e6 || 0;
/* The anchor points of a shape where they are now: each at its part of the box of the shape, however large that is,
   and turned about the middle as the shape is, with the direction of its side turned as much. A shape of a primitive
   the tool has not has none. */
export function anchorsOf(shape: DeepReadonly<ScribblesShape>): AnchorAt[] {
  const primitive = primitiveOf(shape.primitive);
  if (!primitive) {
    return [];
  }
  const [midX, midY, turn] = [shape.x + shape.width / 2, shape.y + shape.height / 2, shape.rotation ?? 0];
  return primitive.anchors.map(anchor => {
    const [x, y] = about(shape.x + anchor.x * shape.width, shape.y + anchor.y * shape.height, midX, midY, turn);
    const [dx, dy] = about(...WAYS[anchor.leaves], 0, 0, turn);
    return { id: anchor.id, x: tenth(x), y: tenth(y), leaves: [exact(dx), exact(dy)] };
  });
}
export const anchorOf = (shape: DeepReadonly<ScribblesShape>, id: string): AnchorAt | undefined =>
  anchorsOf(shape).find(anchor => anchor.id === id);
/* the anchor point of a shape that is nearest to a place */
export function nearestAnchor(shape: DeepReadonly<ScribblesShape>, x: number, y: number): AnchorAt | undefined {
  let nearest: AnchorAt | undefined;
  let far = Infinity;
  for (const anchor of anchorsOf(shape)) {
    const off = Math.hypot(anchor.x - x, anchor.y - y);
    if (off < far) {
      [nearest, far] = [anchor, off];
    }
  }
  return nearest;
}
/* the anchor point an end of a line is on now, where it names a shape of the drawing and an anchor point it has */
export function anchorUnder(end: DeepReadonly<ScribblesEnd>, among: Among): AnchorAt | undefined {
  if (end.object === undefined || end.anchor === undefined) {
    return undefined;
  }
  const shape = among.get(end.object);
  return shape?.type === 'shape' ? anchorOf(shape, end.anchor) : undefined;
}
/* Where an end of a line is now: on its anchor point, however its shape was moved, turned or scaled since the line
   was written, leaving in the direction of that anchor point; and at the place it last had where it is loose, or
   where its shape or its anchor point is not there. */
export function endAt(end: DeepReadonly<ScribblesEnd>, among: Among): RouteEnd {
  const anchor = anchorUnder(end, among);
  return anchor ? { x: anchor.x, y: anchor.y, leaves: anchor.leaves } : { x: end.x, y: end.y };
}
/* the route of a line in a drawing: from where its ends are now, drawn short of an end by what its mark needs */
export function routeOf(line: DeepReadonly<ScribblesLine>, among: Among): Route {
  const size = line.size ?? DEFAULTS.size;
  return routed(line.route ?? DEFAULTS.route, endAt(line.from, among), endAt(line.to, among), {
    bend: line.bend,
    backBegin: markOf(line.begin ?? DEFAULTS.end, size)?.back,
    backEnd: markOf(line.end ?? DEFAULTS.end, size)?.back,
  });
}
/* the two ends of a line as they were last written, as a line of points */
const endsOf = (line: DeepReadonly<ScribblesLine>): number[] => [line.from.x, line.from.y, line.to.x, line.to.y];
/* the box around a line of points */
function around(points: readonly number[]): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let at = 0; at + 1 < points.length; at += 2) {
    left = Math.min(left, points[at]);
    right = Math.max(right, points[at]);
    top = Math.min(top, points[at + 1]);
    bottom = Math.max(bottom, points[at + 1]);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/* the box an object takes on the surface, with its line and as it is turned */
export function boxOf(object: DeepReadonly<ScribblesObject>, among?: Among): Box {
  const beyond = reach(object);
  let box: Box;
  if (object.type === 'line') {
    box = around(among ? routeOf(object, among).points : endsOf(object));
  } else {
    box = turned(
      { x: object.x, y: object.y, width: object.width ?? 0, height: object.height ?? 0 },
      object.rotation ?? 0,
    );
  }
  return { x: box.x - beyond, y: box.y - beyond, width: box.width + 2 * beyond, height: box.height + 2 * beyond };
}
/* the box around everything a drawing holds; none for a drawing that holds nothing */
export function boundsOf(objects: ReadonlyArray<DeepReadonly<ScribblesObject>>): Box | undefined {
  if (!objects.length) {
    return undefined;
  }
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const among = amongOf(objects);
  for (const object of objects) {
    const box = boxOf(object, among);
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
  if (!bounds) {
    return { x: 0, y: 0, k: 1 };
  }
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

/* a place turned about another, in degrees clockwise as the surface counts them */
function about(x: number, y: number, midX: number, midY: number, degrees: number): [number, number] {
  if (!degrees) {
    return [x, y];
  }
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [midX + (x - midX) * cos - (y - midY) * sin, midY + (x - midX) * sin + (y - midY) * cos];
}
/* what has a box: a stroke, a shape and a text, of which a label has no size of its own */
type WithBox = Exclude<DeepReadonly<ScribblesObject>, { type: 'line' }>;
const sizeOf = (object: WithBox): [number, number] => [object.width ?? 0, object.height ?? 0];
/* a place of the surface as an object with a box has it before it is turned, counted from the corner of its box */
function within(object: WithBox, x: number, y: number): [number, number] {
  const [width, height] = sizeOf(object);
  const [px, py] = about(x, y, object.x + width / 2, object.y + height / 2, -(object.rotation ?? 0));
  return [px - object.x, py - object.y];
}

/* How far a place of the surface lies from the line of a stroke, less half the width the stroke has there: nothing
   or less where the place is on what is drawn of it. The place is taken to where the stroke lies before it is
   turned. A brush is as wide as it is at the wider of the two places a part of its line lies between. */
function beside(stroke: DeepReadonly<ScribblesStroke>, x: number, y: number): number {
  const [px, py] = within(stroke, x, y);
  const { points, widths } = stroke;
  const half = ((stroke.size ?? DEFAULTS.size) * PEN_LOOKS[stroke.pen ?? DEFAULTS.pen].times) / 2;
  const wide = (at: number): number => (widths ? (widths[at] ?? 1) : 1);
  if (points.length < 4) {
    return Math.hypot(px - points[0], py - points[1]) - half * wide(0);
  }
  let nearest = Infinity;
  for (let i = 0; i + 3 < points.length; i += 2) {
    const far = off(px, py, points[i], points[i + 1], points[i + 2], points[i + 3]);
    nearest = Math.min(nearest, far - half * Math.max(wide(i / 2), wide(i / 2 + 1)));
  }
  return nearest;
}
/* True where a place, as a shape has it before it is turned, is on what is drawn of the shape when it has no fill, or
   no further from it than slack: on a line of one of its forms, as wide as the line is drawn, or within a form that
   is filled with the line. A shape of a primitive the tool has not is its box. */
function onForms(shape: DeepReadonly<ScribblesShape>, px: number, py: number, slack: number): boolean {
  const primitive = primitiveOf(shape.primitive);
  if (!primitive) {
    return true;
  }
  const reach = (shape.size ?? DEFAULTS.size) / 2 + slack;
  for (const form of primitive.forms) {
    for (const { points, closed } of outlined(form, shape.width, shape.height)) {
      const last = points.length - 2;
      /* whether a line to the right of the place crosses the outline an odd number of times: the place is within */
      let within = false;
      for (let at = closed ? 0 : 2, from = closed ? last : 0; at <= last; from = at, at += 2) {
        const [fromX, fromY, toX, toY] = [points[from], points[from + 1], points[at], points[at + 1]];
        if (off(px, py, fromX, fromY, toX, toY) <= reach) {
          return true;
        }
        if (fromY > py !== toY > py && px < fromX + ((py - fromY) / (toY - fromY)) * (toX - fromX)) {
          within = !within;
        }
      }
      if (within && closed && form.is !== 'line' && form.paint === 'line') {
        return true;
      }
    }
  }
  return false;
}
/* What is under a place of the surface, or no further from it than slack, the object that lies over the others
   first: a stroke where its line is, as wide as it is drawn; a shape that has a fill or says something and a text
   where their box is, turned as they are; a shape that has no fill and says nothing where its forms are drawn; a
   connection line where the line between its ends is, with half its size. */
export function under<T extends DeepReadonly<ScribblesObject>>(
  objects: readonly T[],
  x: number,
  y: number,
  slack: number,
  among: Among = amongOf(objects),
): T | undefined {
  const over = stacked(objects).reverse();
  return over.find(object => {
    if (object.type === 'line') {
      return distanceTo(routeOf(object, among).points, x, y) <= (object.size ?? DEFAULTS.size) / 2 + slack;
    }
    if (object.type !== 'stroke') {
      const [px, py] = within(object, x, y);
      const [width, height] = sizeOf(object);
      const open = object.type === 'shape' && (object.fill ?? DEFAULTS.fill) === NO_FILL && !object.text;
      /* the line of a shape lies on the sides of its box, half of it beyond them */
      const by = open ? slack + (object.size ?? DEFAULTS.size) / 2 : slack;
      if (px < -by || py < -by || px > width + by || py > height + by) {
        return false;
      }
      return !open || onForms(object, px, py, slack);
    }
    const box = boxOf(object);
    if (x < box.x - slack || y < box.y - slack || x > box.x + box.width + slack || y > box.y + box.height + slack) {
      return false;
    }
    return beside(object, x, y) <= slack;
  });
}

/* The shape an end of a line would be on at a place of the surface (FR-021): of the shapes that have an anchor point
   the one that lies over the others whose box, turned as it is, holds the place or is no further from it than slack.
   The whole box counts, also of a shape that has no fill: a line is let go on a shape, not on its outline. */
export function shapeAt<T extends DeepReadonly<ScribblesObject>>(
  objects: readonly T[],
  x: number,
  y: number,
  slack: number,
): (T & DeepReadonly<ScribblesShape>) | undefined {
  let over: (T & DeepReadonly<ScribblesShape>) | undefined;
  for (const object of objects) {
    if (object.type !== 'shape') {
      continue;
    }
    if (over && (object.order < over.order || (object.order === over.order && object.id < over.id))) {
      continue;
    }
    const [px, py] = within(object, x, y);
    if (px < -slack || py < -slack || px > object.width + slack || py > object.height + slack) {
      continue;
    }
    if (primitiveOf(object.primitive)?.anchors.length) {
      over = object as T & DeepReadonly<ScribblesShape>;
    }
  }
  return over;
}
/* The end a place of the surface makes: on the anchor point that is nearest to it of the shape that is there, saying
   where that anchor point is now, and loose at the place where no shape is. */
export function endOn(
  objects: ReadonlyArray<DeepReadonly<ScribblesObject>>,
  x: number,
  y: number,
  slack: number,
): ScribblesEnd {
  const shape = shapeAt(objects, x, y, slack);
  const anchor = shape && nearestAnchor(shape, x, y);
  return shape && anchor
    ? { object: shape.id, anchor: anchor.id, x: anchor.x, y: anchor.y }
    : { x: tenth(x), y: tenth(y) };
}

/* The lines that are neither where they were nor as the others that go while the named objects are moved, scaled or
   turned together (FR-022): a line that goes and has an end on a shape that stays, which keeps that end there, and a
   line that stays and has an end on a shape that goes, which follows it. An end that names a shape the drawing has
   not is as one on a shape that stays. */
export function drawnAnew<T extends DeepReadonly<ScribblesObject>>(
  objects: readonly T[],
  goes: ReadonlySet<string>,
): T[] {
  return objects.filter(object => {
    if (object.type !== 'line') {
      return false;
    }
    const along = goes.has(object.id);
    return [object.from, object.to].some(end => end.object !== undefined && goes.has(end.object) !== along);
  });
}

/* whether the line between two places passes through a box, or lies in it */
function crosses(box: Box, fromX: number, fromY: number, toX: number, toY: number): boolean {
  /* the part of the line that is between the sides of the box, as parts of its length (Liang and Barsky) */
  let [enters, leaves] = [0, 1];
  const [dx, dy] = [toX - fromX, toY - fromY];
  for (const [by, to] of [
    [-dx, fromX - box.x],
    [dx, box.x + box.width - fromX],
    [-dy, fromY - box.y],
    [dy, box.y + box.height - fromY],
  ]) {
    if (!by) {
      if (to < 0) {
        return false;
      }
      continue;
    }
    const part = to / by;
    if (by < 0) {
      enters = Math.max(enters, part);
    } else {
      leaves = Math.min(leaves, part);
    }
    if (enters > leaves) {
      return false;
    }
  }
  return true;
}
/* the four corners of the box of an object as it is turned, around it */
function cornersOf(object: WithBox): Array<[number, number]> {
  const [width, height] = sizeOf(object);
  const [midX, midY] = [object.x + width / 2, object.y + height / 2];
  return (
    [
      [object.x, object.y],
      [object.x + width, object.y],
      [object.x + width, object.y + height],
      [object.x, object.y + height],
    ] as const
  ).map(([x, y]) => about(x, y, midX, midY, object.rotation ?? 0));
}
/* What a frame touches (FR-028), in the order the objects are held in: a stroke whose line passes through the frame,
   as wide as it is drawn; a shape and a text whose box, turned as it is, has a part in the frame; a connection line
   that passes through it. */
export function touched<T extends DeepReadonly<ScribblesObject>>(
  objects: readonly T[],
  frame: Box,
  among: Among = amongOf(objects),
): T[] {
  const grown = (by: number): Box => ({
    x: frame.x - by,
    y: frame.y - by,
    width: frame.width + 2 * by,
    height: frame.height + 2 * by,
  });
  return objects.filter(object => {
    if (object.type === 'line') {
      const { points } = routeOf(object, among);
      const box = grown((object.size ?? DEFAULTS.size) / 2);
      for (let at = 0; at + 3 < points.length; at += 2) {
        if (crosses(box, points[at], points[at + 1], points[at + 2], points[at + 3])) {
          return true;
        }
      }
      return false;
    }
    if (object.type === 'stroke') {
      const [width, height] = sizeOf(object);
      const [midX, midY] = [object.x + width / 2, object.y + height / 2];
      const { points } = object;
      const place = (at: number): [number, number] =>
        about(object.x + points[at], object.y + points[at + 1], midX, midY, object.rotation ?? 0);
      const box = grown(((object.size ?? DEFAULTS.size) * PEN_LOOKS[object.pen ?? DEFAULTS.pen].times) / 2);
      let [fromX, fromY] = place(0);
      if (points.length < 4) {
        return crosses(box, fromX, fromY, fromX, fromY);
      }
      for (let at = 2; at + 1 < points.length; at += 2) {
        const [toX, toY] = place(at);
        if (crosses(box, fromX, fromY, toX, toY)) {
          return true;
        }
        [fromX, fromY] = [toX, toY];
      }
      return false;
    }
    /* a box has a part in the frame where an edge of it passes through the frame, or the frame lies within it */
    const corners = cornersOf(object);
    if (corners.some(([x, y], at) => crosses(frame, x, y, ...corners[(at + 1) % 4]))) {
      return true;
    }
    const [px, py] = within(object, frame.x, frame.y);
    const [width, height] = sizeOf(object);
    return px >= 0 && py >= 0 && px <= width && py <= height;
  });
}

/* a box, and how far it is turned about its middle */
export interface Frame extends Box {
  rotation: number;
}
/* The frame of what is selected (research R13): for one object its box, turned as the object is, and for several the
   box around them all as they are turned. It is the box and not the line that is drawn around it. A connection line
   has the box around its route where the drawing it is of is handed, with its ends where their anchor points are
   now, and around its two ends as they were last written otherwise. Nothing has no frame. */
export function frameOf(objects: ReadonlyArray<DeepReadonly<ScribblesObject>>, among?: Among): Frame | undefined {
  if (!objects.length) {
    return undefined;
  }
  const own = (object: DeepReadonly<ScribblesObject>): Frame => {
    if (object.type !== 'line') {
      const [width, height] = sizeOf(object);
      return { x: object.x, y: object.y, width, height, rotation: object.rotation ?? 0 };
    }
    return { ...around(among ? routeOf(object, among).points : endsOf(object)), rotation: 0 };
  };
  if (objects.length === 1) {
    return own(objects[0]);
  }
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const object of objects) {
    const { rotation, ...box } = own(object);
    const around = turned(box, rotation);
    left = Math.min(left, around.x);
    top = Math.min(top, around.y);
    right = Math.max(right, around.x + around.width);
    bottom = Math.max(bottom, around.y + around.height);
  }
  return { x: tenth(left), y: tenth(top), width: tenth(right - left), height: tenth(bottom - top), rotation: 0 };
}

/* An object moved by so much (research R4): its corner is elsewhere and its points are the ones they were; a
   connection line has both ends elsewhere, attached as they were. Moved by less than a tenth it is the object it
   was. */
export function moved<T extends DeepReadonly<ScribblesObject>>(object: T, dx: number, dy: number): T {
  if (object.type === 'line') {
    const [from, to] = [object.from, object.to].map(end => ({ ...end, x: tenth(end.x + dx), y: tenth(end.y + dy) }));
    return from.x === object.from.x && from.y === object.from.y && to.x === object.to.x && to.y === object.to.y
      ? object
      : { ...object, from, to };
  }
  const [x, y] = [tenth(object.x + dx), tenth(object.y + dy)];
  return x === object.x && y === object.y ? object : { ...object, x, y };
}

/* a turn as the file holds it: more than -180 and at most 180 degrees, in tenths */
const turnOf = (degrees: number): number => {
  const turn = tenth(degrees - 360 * Math.ceil((degrees - 180) / 360));
  return turn <= -180 ? turn + 360 : turn;
};
/* An object turned about a place by so many degrees, clockwise (research R4): its middle goes around the place, and
   it is turned as much about its middle, so that several that are turned about one place turn together. A turn that
   comes to none is not said. A connection line has its ends, and the handle of its curve, turned. */
export function turnedBy<T extends DeepReadonly<ScribblesObject>>(
  object: T,
  degrees: number,
  [midX, midY]: readonly [number, number],
): T {
  /* a whole turn is none */
  if (!turnOf(degrees)) {
    return object;
  }
  if (object.type === 'line') {
    const [from, to] = [object.from, object.to].map(end => {
      const [x, y] = about(end.x, end.y, midX, midY, degrees);
      return { ...end, x: tenth(x), y: tenth(y) };
    });
    const bend = object.bend && about(object.bend[0], object.bend[1], 0, 0, degrees).map(tenth);
    return { ...object, from, to, ...(bend ? { bend } : {}) };
  }
  const [width, height] = sizeOf(object);
  const [x, y] = about(object.x + width / 2, object.y + height / 2, midX, midY, degrees);
  const { rotation: was = 0, ...rest } = object;
  const rotation = turnOf(was + degrees);
  return {
    ...rest,
    x: tenth(x - width / 2),
    y: tenth(y - height / 2),
    ...(rotation ? { rotation } : {}),
  } as unknown as T;
}

/* a place scaled about another by so much across and so much down, in directions that are turned by so much */
function scaledAbout(
  x: number,
  y: number,
  midX: number,
  midY: number,
  across: number,
  down: number,
  turn: number,
): [number, number] {
  const [ownX, ownY] = about(x - midX, y - midY, 0, 0, -turn);
  const [toX, toY] = about(ownX * across, ownY * down, 0, 0, turn);
  return [midX + toX, midY + toY];
}
/* An object scaled about a place, by so much across and so much down (research R4): the middle of its box goes away
   from the place or towards it, and its box is scaled. An object that is turned otherwise than the scaling is scaled
   in its own directions, by what the scaling comes to along each of them, so it stays a box that is turned and is not
   sheared. turn says how far the directions of the scaling are turned: the frame of one object is turned as the
   object is, and scales it along its own sides. The points of a stroke are scaled with its box, in tenths and none
   beyond it; the width of its line and the widths of a brush stay. A connection line has its ends and the handle of
   its curve scaled. Scaled by one it is the object it was. */
export function scaledBy<T extends DeepReadonly<ScribblesObject>>(
  object: T,
  across: number,
  down: number,
  [midX, midY]: readonly [number, number],
  turn = 0,
): T {
  if (across === 1 && down === 1) {
    return object;
  }
  if (object.type === 'line') {
    const [from, to] = [object.from, object.to].map(end => {
      const [x, y] = scaledAbout(end.x, end.y, midX, midY, across, down, turn);
      return { ...end, x: tenth(x), y: tenth(y) };
    });
    const bend = object.bend && scaledAbout(object.bend[0], object.bend[1], 0, 0, across, down, turn).map(tenth);
    return { ...object, from, to, ...(bend ? { bend } : {}) };
  }
  const [wide, high] = sizeOf(object);
  const angle = (((object.rotation ?? 0) - turn) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  /* how much longer the object's own two directions are after the scaling */
  const [byWidth, byHeight] = [Math.hypot(across * cos, down * sin), Math.hypot(across * sin, down * cos)];
  const [width, height] = [wide * byWidth, high * byHeight];
  const [toX, toY] = scaledAbout(object.x + wide / 2, object.y + high / 2, midX, midY, across, down, turn);
  const box = { x: tenth(toX - width / 2), y: tenth(toY - height / 2) };
  const sized = 'width' in object ? { width: tenth(width), height: tenth(height) } : {};
  if (object.type !== 'stroke') {
    return { ...object, ...box, ...sized };
  }
  const points = object.points.map((value, at) =>
    Math.min(tenth(at % 2 ? height : width), tenth(value * (at % 2 ? byHeight : byWidth))),
  );
  return { ...object, ...box, ...sized, points };
}

/* True where a place is within a frame as it is turned, or no further from it than by. */
export function inFrame(frame: Frame, x: number, y: number, by = 0): boolean {
  const [ownX, ownY] = about(x, y, frame.x + frame.width / 2, frame.y + frame.height / 2, -frame.rotation);
  return (
    ownX >= frame.x - by &&
    ownX <= frame.x + frame.width + by &&
    ownY >= frame.y - by &&
    ownY <= frame.y + frame.height + by
  );
}

/* The least a side of a frame is scaled to (research R13): eight units, or what it is where that is less. */
const LEAST_SIDE = 8;
/* By how much a frame is scaled, across and down, to come to a size: never to less than eight units a side, never
   inside out, which a size less than nothing asks for, and a side of nothing as it is. */
export function factors(frame: Box, width: number, height: number): [number, number] {
  const by = (side: number, to: number): number => (side > 0 ? Math.max(Math.min(LEAST_SIDE, side), to) / side : 1);
  return [by(frame.width, width), by(frame.height, height)];
}

/* The handles a frame is scaled by: its four corners and the middles of its four sides, named as the points of a
   compass with the top as north. */
export const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type Handle = (typeof HANDLES)[number];
/* where a handle is on a frame: as parts of its width and its height, from its top left corner */
const AT: Record<Handle, readonly [number, number]> = {
  nw: [0, 0],
  n: [0.5, 0],
  ne: [1, 0],
  e: [1, 0.5],
  se: [1, 1],
  s: [0.5, 1],
  sw: [0, 1],
  w: [0, 0.5],
};
/* the place of a handle of a frame on the surface, as the frame is turned */
export function handleAt(frame: Frame, handle: Handle): [number, number] {
  const [partX, partY] = AT[handle];
  return about(
    frame.x + partX * frame.width,
    frame.y + partY * frame.height,
    frame.x + frame.width / 2,
    frame.y + frame.height / 2,
    frame.rotation,
  );
}
/* a scaling: by how much across and down, about which place, in directions that are turned by so much */
export interface Scaling {
  across: number;
  down: number;
  about: [number, number];
  turn: number;
}
/* The scaling a handle that is dragged to a place asks for (research R13): about the handle across from it, which
   stays where it is, in the directions of the frame. A handle of a side scales that side's direction alone. A corner
   keeps the proportions of the frame, by the larger of the two it is dragged to, unless free lets them go. It stops
   as factors says. */
export function scaling(frame: Frame, handle: Handle, [x, y]: readonly [number, number], free = false): Scaling {
  const [partX, partY] = AT[handle];
  /* the place as the frame has it before it is turned */
  const [ownX, ownY] = about(x, y, frame.x + frame.width / 2, frame.y + frame.height / 2, -frame.rotation);
  const [fixedX, fixedY] = [frame.x + (1 - partX) * frame.width, frame.y + (1 - partY) * frame.height];
  const width = partX === 0.5 ? frame.width : partX ? ownX - fixedX : fixedX - ownX;
  const height = partY === 0.5 ? frame.height : partY ? ownY - fixedY : fixedY - ownY;
  let [across, down] = factors(frame, width, height);
  if (partX !== 0.5 && partY !== 0.5 && !free) {
    const both = !frame.width ? down : !frame.height ? across : Math.max(across, down);
    [across, down] = [both, both];
  }
  const opposite = HANDLES[(HANDLES.indexOf(handle) + 4) % 8];
  return { across, down, about: handleAt(frame, opposite), turn: frame.rotation };
}

/* ---- the erasers (research R12) --------------------------------------------------------------------------------- */

/* The part of the line from a to b that is no further than far from the line from c to d, as parts of its length
   from 0 to 1: one stretch, as what lies that near a line has no dent. It is what is in the circle about c, in the
   one about d, or between the two lines that run beside c to d. Nothing where no part is that near. */
function near(
  [ax, ay, bx, by]: readonly [number, number, number, number],
  [cx, cy, dx, dy]: readonly [number, number, number, number],
  far: number,
): [number, number] | undefined {
  const [ux, uy] = [bx - ax, by - ay];
  const long = ux * ux + uy * uy;
  if (!long) {
    return off(ax, ay, cx, cy, dx, dy) <= far ? [0, 1] : undefined;
  }
  let [from, to] = [Infinity, -Infinity];
  /* in the circle about a place */
  for (const [px, py] of [
    [cx, cy],
    [dx, dy],
  ]) {
    const half = ux * (ax - px) + uy * (ay - py);
    const under = half * half - long * ((ax - px) ** 2 + (ay - py) ** 2 - far * far);
    if (under < 0) {
      continue;
    }
    const root = Math.sqrt(under);
    from = Math.min(from, (-half - root) / long);
    to = Math.max(to, (-half + root) / long);
  }
  /* beside the line from c to d: between its ends along it, and no further than far across it */
  const [vx, vy] = [dx - cx, dy - cy];
  const length = Math.hypot(vx, vy);
  if (length) {
    const [ex, ey] = [vx / length, vy / length];
    let [enters, leaves] = [-Infinity, Infinity];
    for (const [starts, grows, least, most] of [
      [(ax - cx) * ex + (ay - cy) * ey, ux * ex + uy * ey, 0, length],
      [(ay - cy) * ex - (ax - cx) * ey, uy * ex - ux * ey, -far, far],
    ]) {
      if (!grows) {
        if (starts < least || starts > most) {
          [enters, leaves] = [Infinity, -Infinity];
        }
        continue;
      }
      const [one, other] = [(least - starts) / grows, (most - starts) / grows];
      enters = Math.max(enters, Math.min(one, other));
      leaves = Math.min(leaves, Math.max(one, other));
    }
    if (enters <= leaves) {
      [from, to] = [Math.min(from, enters), Math.max(to, leaves)];
    }
  }
  [from, to] = [Math.max(0, from), Math.min(1, to)];
  return from <= to ? [from, to] : undefined;
}
/* The stretches of a stroke that are under a circle that is dragged along a path (FR-025, FR-026), each from one
   place on its line to another, counted in its points: 2.5 is halfway from its third point to its fourth. They are in
   the order of the line and none reaches the next. The path is taken to where the stroke lies before it is turned,
   and the line counts as wide as it is drawn: a brush as wide as at the wider end of a part of its line. A path of
   one place is a circle that stands still. */
function stretches(
  stroke: DeepReadonly<ScribblesStroke>,
  path: readonly number[],
  radius: number,
): Array<[number, number]> {
  const { points, widths } = stroke;
  if (path.length < 2 || points.length < 2) {
    return [];
  }
  const half = ((stroke.size ?? DEFAULTS.size) * PEN_LOOKS[stroke.pen ?? DEFAULTS.pen].times) / 2;
  const wide = (at: number): number => (widths ? (widths[at] ?? 1) : 1);
  const widest = radius + half * Math.max(1, ...(widths ?? []));
  /* the parts of the path that come near the box of the stroke at all */
  const along: Array<[number, number, number, number]> = [];
  const places: Array<[number, number]> = [];
  for (let i = 0; i + 1 < path.length; i += 2) {
    places.push(within(stroke, path[i], path[i + 1]));
  }
  const [width, height] = [stroke.width, stroke.height];
  for (let i = 0; i < Math.max(1, places.length - 1); i++) {
    const [[cx, cy], [dx, dy]] = [places[i], places[Math.min(i + 1, places.length - 1)]];
    if (Math.max(cx, dx) < -widest || Math.min(cx, dx) > width + widest) {
      continue;
    }
    if (Math.max(cy, dy) < -widest || Math.min(cy, dy) > height + widest) {
      continue;
    }
    along.push([cx, cy, dx, dy]);
  }
  if (!along.length) {
    return [];
  }
  const found: Array<[number, number]> = [];
  const last = Math.max(1, points.length / 2 - 1);
  for (let i = 0; i < last; i++) {
    const to = Math.min(i + 1, points.length / 2 - 1);
    const part = [points[2 * i], points[2 * i + 1], points[2 * to], points[2 * to + 1]] as const;
    const far = radius + half * Math.max(wide(i), wide(to));
    for (const drag of along) {
      const stretch = near(part, drag, far);
      if (stretch) {
        found.push([i + stretch[0], i + stretch[1]]);
      }
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const joined: Array<[number, number]> = [];
  for (const stretch of found) {
    const before = joined[joined.length - 1];
    if (before && stretch[0] <= before[1] + 1e-9) {
      before[1] = Math.max(before[1], stretch[1]);
    } else {
      joined.push([stretch[0], stretch[1]]);
    }
  }
  return joined;
}
/* whether a stroke comes under a circle that is dragged along a path: what the stroke eraser takes (FR-025) */
export const rubbed = (stroke: DeepReadonly<ScribblesStroke>, path: readonly number[], radius: number): boolean =>
  stretches(stroke, path, radius).length > 0;

/* a part of a stroke: its own box, its points counted from that, and for a brush the width at each */
export interface StrokePart extends Box {
  points: number[];
  widths?: number[];
}
/* what is left over of a stroke and is shorter than this is nothing */
const CRUMB = 0.1;
/* What is left of a stroke when what is under a circle that is dragged along a path is cut out (FR-026): its parts in
   the order of its line, each with the points it had between its ends, at a cut the place and the width the stroke
   had there, and a box of its own. A part of a stroke that is turned is turned as the stroke is, about its own
   middle, so its box is where it lies before that. Nothing is left where all of the stroke was under the circle; and
   where none of it was, the answer is no parts at all but that it is as it was. */
export function left(
  stroke: DeepReadonly<ScribblesStroke>,
  path: readonly number[],
  radius: number,
): StrokePart[] | undefined {
  const under = stretches(stroke, path, radius);
  if (!under.length) {
    return undefined;
  }
  const { points, widths } = stroke;
  const count = points.length / 2;
  if (count < 2) {
    return [];
  }
  /* a circle that only touched the line took nothing of it */
  const gone = under.filter(([starts, ends]) => ends - starts > 1e-9);
  if (!gone.length) {
    return undefined;
  }
  /* the place and the width on the line, at a point or between two */
  const at = (where: number): [number, number, number] => {
    const from = Math.min(Math.floor(where), count - 2);
    const part = where - from;
    const between = (a: number, b: number): number => a + (b - a) * part;
    return [
      between(points[2 * from], points[2 * from + 2]),
      between(points[2 * from + 1], points[2 * from + 3]),
      widths ? between(widths[from] ?? 1, widths[from + 1] ?? 1) : 1,
    ];
  };
  const [midX, midY] = [stroke.x + stroke.width / 2, stroke.y + stroke.height / 2];
  const parts: StrokePart[] = [];
  const keep = (from: number, to: number): void => {
    if (to <= from) {
      return;
    }
    const places = [at(from)];
    for (let i = Math.floor(from) + 1; i < to; i++) {
      places.push(at(i));
    }
    places.push(at(to));
    let long = 0;
    for (let i = 1; i < places.length; i++) {
      long += Math.hypot(places[i][0] - places[i - 1][0], places[i][1] - places[i - 1][1]);
    }
    if (long < CRUMB) {
      return;
    }
    const box = boxed(places.flatMap(([x, y]) => [stroke.x + x, stroke.y + y]));
    const part: StrokePart = { x: box.x, y: box.y, width: box.width, height: box.height, points: [] };
    const wide: number[] = [];
    for (let i = 0; i < places.length; i++) {
      const [x, y] = [box.points[2 * i], box.points[2 * i + 1]];
      const before = part.points.length - 2;
      if (i && x === part.points[before] && y === part.points[before + 1]) {
        continue;
      }
      part.points.push(x, y);
      wide.push(tenth(Math.min(WIDTH_RANGE[1], Math.max(WIDTH_RANGE[0], places[i][2]))));
    }
    if (widths) {
      part.widths = wide;
    }
    if (stroke.rotation) {
      const [x, y] = about(box.x + box.width / 2, box.y + box.height / 2, midX, midY, stroke.rotation);
      [part.x, part.y] = [tenth(x - box.width / 2), tenth(y - box.height / 2)];
    }
    parts.push(part);
  };
  let from = 0;
  for (const [starts, ends] of gone) {
    keep(from, starts);
    from = ends;
  }
  keep(from, count - 1);
  return parts;
}

/* ---- texts (research R14) --------------------------------------------------------------------------------------- */

/* What measures a text: how wide and how high what it says is, written as it says, in the units of the drawing; with
   a width to wrap in, how high it is once its lines are broken to that width. The page measures where it draws, and
   a test hands a measure of its own: a font of the system differs between two computers, so no size of a label is in
   its file. */
export type Measure = (words: DeepReadonly<ScribblesWords>, wrap?: number) => readonly [number, number];
export const isLabel = (object: DeepReadonly<ScribblesObject>): object is DeepReadonly<ScribblesText> =>
  object.type === 'text' && (object.form ?? DEFAULTS.form) === 'label';
/* a label as large as it measures: the label with a box, which what selects, frames, turns and scales works on, and
   which is never written */
export function sized<T extends DeepReadonly<ScribblesText>>(label: T, measure: Measure): T {
  const [width, height] = measure(label);
  return { ...label, width: tenth(width), height: tenth(height) };
}
const SIZED = new WeakMap<Measure, WeakMap<object, object>>();
/* The objects of a drawing with every label as large as it measures. An object that is no label is the object it
   was, and a label that was measured before is the one it was made then, so what is drawn of it is not drawn again. */
export function sizedBy<T extends DeepReadonly<ScribblesObject>>(objects: readonly T[], measure: Measure): T[] {
  if (!objects.some(isLabel)) {
    return objects as T[];
  }
  let made = SIZED.get(measure);
  if (!made) {
    SIZED.set(measure, (made = new WeakMap()));
  }
  return objects.map(object => {
    if (!isLabel(object)) {
      return object;
    }
    let label = made.get(object) as T | undefined;
    if (!label) {
      made.set(object, (label = sized(object, measure) as T));
    }
    return label;
  });
}
/* A box at another size: its upper left corner stays where it is drawn, however the box is turned, and the box
   grows away from it or shrinks towards it. A text starts at that corner, so one that says more or is written larger
   begins where it began. At the size it has it is the box it was. */
export function cornered<T extends Box & { rotation?: number }>(box: T, width: number, height: number): T {
  const [wide, high] = [tenth(width), tenth(height)];
  if (wide === box.width && high === box.height) {
    return box;
  }
  const [dx, dy] = about((wide - box.width) / 2, (high - box.height) / 2, 0, 0, box.rotation ?? 0);
  const [midX, midY] = [box.x + box.width / 2 + dx, box.y + box.height / 2 + dy];
  return { ...box, x: tenth(midX - wide / 2), y: tenth(midY - high / 2), width: wide, height: high };
}
/* A box that is as high as it has to be, where that is higher than it is: its upper side stays where it is drawn,
   however the box is turned, and the box grows away from it. */
export const heightened = <T extends Box & { rotation?: number }>(box: T, height: number): T =>
  tenth(height) > box.height ? cornered(box, box.width, height) : box;
