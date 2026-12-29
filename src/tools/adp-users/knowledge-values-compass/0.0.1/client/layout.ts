/* How a values compass is laid out: every value keeps its own direction round the middle, in the order of the document,
   and stands the nearer to the middle the more it is valued. A value that was not weighed yet stands on the outer
   ring. A name that would lie over another moves further out, and what is valued less never stands nearer than what
   is valued more. The compass is in the middle of its plane, so that it stays where it is while it changes. Nothing
   here draws. */
import { type DeepReadonly, type Point, widthOf } from '../../../../../core/client/portal/tool/kit';
import type { CompassDocument } from '../document';
import { reflected } from '../format/result';
import type { Standing } from '../format/standing';
import { nth } from '../../../../../core/platform/present';

type Compass = DeepReadonly<CompassDocument>;

const TURN = Math.PI * 2;
/* the rings are wider than high, as names are */
const WIDE = 1.5;
/* how far from the middle what is valued most and least stands, and what was not weighed yet, measured upwards */
const NEAR = 64;
const FAR = 170;
export const OUTER = 205;
/* where the rings are drawn: the middle, and the outer one */
export const RINGS = [NEAR, (NEAR + FAR) / 2, FAR] as const;
const HEIGHT = 34;
const MARGIN = 14;
const STEP = 6;
/* the room of the mark on a value that was thought through as a virtue */
const MARK = 16;
/* how far a name moves out at most to be clear of the others */
const MOST_OUT = 1200;

export interface Placed {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Laid {
  readonly middle: Point;
  readonly width: number;
  readonly height: number;
  /* the values, by their places in the document */
  readonly values: readonly Placed[];
}

/** The direction of a value among as many. */
const directionOf = (at: number, count: number): number => -Math.PI / 2 + (at * TURN) / Math.max(1, count);
/** The place among as many values that a point, from the middle, is nearest to. */
export function placeNear(at: Point, count: number): number {
  const direction = Math.atan2(at.y, at.x / WIDE) + Math.PI / 2;
  return Math.round(((((direction % TURN) + TURN) % TURN) / TURN) * count) % Math.max(1, count);
}
export const ringOf = (radius: number): { rx: number; ry: number } => ({ rx: radius * WIDE, ry: radius });

/* whether two boxes lie over each other, or nearly */
const BETWEEN = 10;
const meet = (a: Placed, b: Placed): boolean =>
  a.x < b.x + b.width + BETWEEN &&
  b.x < a.x + a.width + BETWEEN &&
  a.y < b.y + b.height + BETWEEN &&
  b.y < a.y + a.height + BETWEEN;

/** Where every value stands; a standing is given for each. */
export function laidOut(doc: Compass, standings: readonly Standing[]): Laid {
  const place = new Map(doc.values.map((value, at) => [value.id, at] as const));
  const alone = standings.filter(one => one.rank === 1).length === 1;
  const boxes: Placed[] = [];
  const values: Placed[] = [];
  /* how far out the last value stands, and what it got: one that got less starts from there */
  let [out, share] = [0, 2];
  let furthest = 0;
  for (const standing of standings) {
    const at = place.get(standing.id);
    if (at === undefined) {
      continue;
    }
    const direction = directionOf(at, doc.values.length);
    const value = nth(doc.values, at);
    const width = widthOf(value.name, 7, (standing.rank === null ? 44 : 64) + (reflected(value) ? MARK : 0), 236);
    const own = standing.share ?? -1;
    if (own < share) {
      out = furthest;
      share = own;
    }
    const wanted =
      standing.share === null ? OUTER : standing.rank === 1 && alone ? 0 : NEAR + (1 - standing.share) * (FAR - NEAR);
    let radius = Math.max(wanted, out);
    let box: Placed;
    do {
      box = {
        x: Math.cos(direction) * radius * WIDE - width / 2,
        y: Math.sin(direction) * radius - HEIGHT / 2,
        width,
        height: HEIGHT,
      };
      radius += STEP;
    } while (radius < MOST_OUT && boxes.some(other => meet(box, other)));
    furthest = Math.max(furthest, radius - STEP);
    boxes.push(box);
    values[at] = box;
  }
  const ring = standings.some(one => one.share === null) ? OUTER : FAR;
  const across = Math.max(ring * WIDE, ...boxes.map(box => Math.max(-box.x, box.x + box.width))) + MARGIN;
  const down = Math.max(ring, ...boxes.map(box => Math.max(-box.y, box.y + box.height))) + MARGIN;
  return {
    middle: { x: across, y: down },
    width: across * 2,
    height: down * 2,
    values: values.map(box => ({ ...box, x: box.x + across, y: box.y + down })),
  };
}

export const middleOf = (box: Placed): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
/* where a line from the middle of a box to a point leaves the box, a little outside it */
function edgeOf(box: Placed, to: Point, outside: number): Point {
  const from = middleOf(box);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const far = Math.max(
    Math.abs(dx) / (box.width / 2 + outside),
    Math.abs(dy) / (box.height / 2 + outside),
    Number.EPSILON,
  );
  return far <= 1 ? from : { x: from.x + dx / far, y: from.y + dy / far };
}
const fixed = (point: Point): string => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
/** A line from the edge of one value to the edge of another, bent a little so that it passes beside what is between. */
export function lineOf(from: Placed, to: Placed): string {
  const [one, other] = [middleOf(from), middleOf(to)];
  const [dx, dy] = [other.x - one.x, other.y - one.y];
  const bend = { x: (one.x + other.x) / 2 - dy * 0.08, y: (one.y + other.y) / 2 + dx * 0.08 };
  return `M${fixed(edgeOf(from, bend, 2))}Q${fixed(bend)} ${fixed(edgeOf(to, bend, 4))}`;
}
/** A straight line between two points. */
export const across = (from: Point, to: Point): string => `M${fixed(from)}L${fixed(to)}`;
