import type { KeptNote } from '../../../../../core/platform/notes/notes';
import type { DeepReadonly, PlaneView } from '../../../../../core/platform/shapes';
import {
  DEFAULTS,
  NO_FILL,
  type ScribblesEnd,
  type ScribblesLine,
  type ScribblesObject,
  type ScribblesShape,
  type ScribblesStroke,
} from '../document';
import { type Box, PEN_LOOKS, off, tenth, turned } from './geometry/traced';
import {
  type Route,
  type RouteEnd,
  type Side,
  type Vector,
  distanceTo,
  markOf,
  outlined,
  primitiveOf,
  routed,
} from '../../../../libraries/library-shapes/0.0.1/public';
import { nth } from '../../../../../core/platform/present';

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
export const endsOf = (line: DeepReadonly<ScribblesLine>): number[] => [line.from.x, line.from.y, line.to.x, line.to.y];
/* the box around a line of points */
export function around(points: readonly number[]): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let at = 0; at + 1 < points.length; at += 2) {
    left = Math.min(left, nth(points, at));
    right = Math.max(right, nth(points, at));
    top = Math.min(top, nth(points, at + 1));
    bottom = Math.max(bottom, nth(points, at + 1));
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

/** The box around objects and the notes beside them, which lie as the memos of a drawing do. */
export const boundsWithNotes = (
  objects: ReadonlyArray<DeepReadonly<ScribblesObject>>,
  notes: ReadonlyArray<Readonly<KeptNote>> = [],
): Box | undefined =>
  boundsOf([
    ...objects,
    ...notes.map(({ id, text, x, y, width, height }) => ({
      type: 'text' as const,
      form: 'memo' as const,
      order: 0,
      ...{ id, text, x, y, width, height },
    })),
  ]);

/* the objects of a drawing from the one that lies under all to the one that lies over all: by their order, and of two
   that have the same by their id */
export const stacked = <T extends { order: number; id: string }>(objects: readonly T[]): T[] =>
  [...objects].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/* a place turned about another, in degrees clockwise as the surface counts them */
export function about(x: number, y: number, midX: number, midY: number, degrees: number): [number, number] {
  if (!degrees) {
    return [x, y];
  }
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [midX + (x - midX) * cos - (y - midY) * sin, midY + (x - midX) * sin + (y - midY) * cos];
}
/* what has a box: a stroke, a shape and a text, of which a label has no size of its own */
export type WithBox = Exclude<DeepReadonly<ScribblesObject>, { type: 'line' }>;
export const sizeOf = (object: WithBox): [number, number] => [object.width ?? 0, object.height ?? 0];
/* a place of the surface as an object with a box has it before it is turned, counted from the corner of its box */
export function within(object: WithBox, x: number, y: number): [number, number] {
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
    return Math.hypot(px - nth(points, 0), py - nth(points, 1)) - half * wide(0);
  }
  let nearest = Infinity;
  for (let i = 0; i + 3 < points.length; i += 2) {
    const far = off(px, py, nth(points, i), nth(points, i + 1), nth(points, i + 2), nth(points, i + 3));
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
        const [fromX, fromY, toX, toY] = [
          nth(points, from),
          nth(points, from + 1),
          nth(points, at),
          nth(points, at + 1),
        ];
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
