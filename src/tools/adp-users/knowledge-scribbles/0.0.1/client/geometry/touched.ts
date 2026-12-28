/* What a box touches, and turning, sizing and moving what is chosen. */
import type { DeepReadonly } from '../../../../../../core/client/common/tool/kit';
import { DEFAULTS, type ScribblesObject } from '../../document';
import { type Box, PEN_LOOKS, tenth, turned } from './traced';
import { type Among, type WithBox, about, amongOf, around, endsOf, routeOf, sizeOf, within } from '../geometry';
import { knownAs } from '../../../../../../core/platform/fields';
import { leading, nth } from '../../../../../../core/platform/present';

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
  ] as const) {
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
        if (crosses(box, nth(points, at), nth(points, at + 1), nth(points, at + 2), nth(points, at + 3))) {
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
        about(object.x + nth(points, at), object.y + nth(points, at + 1), midX, midY, object.rotation ?? 0);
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
    if (corners.some(([x, y], at) => crosses(frame, x, y, ...nth(corners, (at + 1) % 4)))) {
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
    return own(nth(objects, 0));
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
    const [from, to] = leading(
      [object.from, object.to].map(end => ({ ...end, x: tenth(end.x + dx), y: tenth(end.y + dy) })),
      2,
    );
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
  return knownAs({
    ...rest,
    x: tenth(x - width / 2),
    y: tenth(y - height / 2),
    ...(rotation ? { rotation } : {}),
  });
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
export const AT: Record<Handle, readonly [number, number]> = {
  nw: [0, 0],
  n: [0.5, 0],
  ne: [1, 0],
  e: [1, 0.5],
  se: [1, 1],
  s: [0.5, 1],
  sw: [0, 1],
  w: [0, 0.5],
};
