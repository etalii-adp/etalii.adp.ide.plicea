/* The geometry of a drawing: plain functions that know no page. What a stroke is drawn as (the smooth curve through
   its points, the outline of a brush from its widths, its dash pattern), the box around what a drawing holds, and the
   view that shows all of it. A place is in the units of the drawing, counted as the file counts it. */
import type { DeepReadonly } from '../../../ide/types';
import type { PlaneView } from '../../../ide/zoom';
import type { ScribblesDash, ScribblesObject, ScribblesPen } from './tools-document';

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
    : ((object.size ?? 2) * (object.type === 'stroke' ? PEN_LOOKS[object.pen ?? 'pen'].times : 1)) / 2;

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
