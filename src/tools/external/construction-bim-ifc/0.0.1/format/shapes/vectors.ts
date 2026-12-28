/* Points, directions and placements in three dimensions, and polygons in two: what the shapes of a model are worked out
   with. A placement is the twelve numbers of its three axes and its origin. */
import { present } from '../../../../../../core/platform/present';

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
/** The x, y and z axes and the origin. */
export interface Placement {
  readonly x: Vec3;
  readonly y: Vec3;
  readonly z: Vec3;
  readonly o: Vec3;
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const less = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: Vec3, by: number): Vec3 => [a[0] * by, a[1] * by, a[2] * by];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const long = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3, fallback: Vec3 = [0, 0, 1]): Vec3 => {
  const length = long(a);
  return length > 1e-12 ? times(a, 1 / length) : fallback;
};
export const between = (a: Vec3, b: Vec3, at: number): Vec3 => add(a, times(less(b, a), at));

export const IDENTITY: Placement = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], o: [0, 0, 0] };
/** A direction of a placement, as the one around it sees it. */
export const turnedBy = (at: Placement, v: Vec3): Vec3 =>
  add(add(times(at.x, v[0]), times(at.y, v[1])), times(at.z, v[2]));
/** A point of a placement, as the one around it sees it. */
export const placedAt = (at: Placement, p: Vec3): Vec3 => add(at.o, turnedBy(at, p));
/** A placement within another one, as the one around both sees it. */
export const within = (outer: Placement, inner: Placement): Placement => ({
  x: turnedBy(outer, inner.x),
  y: turnedBy(outer, inner.y),
  z: turnedBy(outer, inner.z),
  o: placedAt(outer, inner.o),
});
/** A point as a placement sees it, for one whose axes stand square on each other and are of length 1. */
export const seenFrom = (at: Placement, p: Vec3): Vec3 => {
  const d = less(p, at.o);
  return [dot(d, at.x), dot(d, at.y), dot(d, at.z)];
};
/** The placement of an axis and a direction of reference, as IfcAxis2Placement3D says it. */
export function placementOf(o: Vec3, axis: Vec3 | undefined, reference: Vec3 | undefined): Placement {
  const z = unit(axis ?? [0, 0, 1]);
  const wanted = reference ?? (Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  const x = unit(less(wanted, times(z, dot(wanted, z))), Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  return { x, y: cross(z, x), z, o };
}

/* ---- polygons ---- */

/** The area of a polygon, positive where it runs against the clock. */
export function areaOf(points: readonly Vec2[]): number {
  let twice = 0;
  points.forEach((a, at) => {
    const b = points[(at + 1) % points.length] ?? a;
    twice += a[0] * b[1] - b[0] * a[1];
  });
  return twice / 2;
}
export const perimeterOf = (points: readonly Vec2[]): number =>
  points.reduce((sum, a, at) => {
    const b = points[(at + 1) % points.length] ?? a;
    return sum + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }, 0);
/** The middle of a polygon, by its area; of its points where it has none. */
export function middleOf(points: readonly Vec2[]): Vec2 {
  const area = areaOf(points);
  if (Math.abs(area) < 1e-9) {
    const sum = points.reduce<Vec2>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
    return [sum[0] / (points.length || 1), sum[1] / (points.length || 1)];
  }
  let [x, y] = [0, 0];
  points.forEach((a, at) => {
    const b = points[(at + 1) % points.length] ?? a;
    const share = a[0] * b[1] - b[0] * a[1];
    x += (a[0] + b[0]) * share;
    y += (a[1] + b[1]) * share;
  });
  return [x / (6 * area), y / (6 * area)];
}
/** Whether a point is within an outline. */
export function insideOf(points: readonly Vec2[], [x, y]: Vec2): boolean {
  let inside = false;
  points.forEach((a, at) => {
    const b = points[(at + 1) % points.length] ?? a;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  });
  return inside;
}
/** The points without the ones that stand on the one before, the last on the first included. */
export const distinct = (points: readonly Vec2[]): Vec2[] => {
  const kept: Vec2[] = [];
  for (const p of points) {
    const last = kept.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-7) {
      kept.push(p);
    }
  }
  const [first, last] = [kept[0], kept.at(-1)];
  if (kept.length > 1 && first && last && Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-7) {
    kept.pop();
  }
  return kept;
};
export const againstClock = (points: readonly Vec2[]): Vec2[] =>
  areaOf(points) < 0 ? [...points].reverse() : [...points];
/** The outline around points: the smallest polygon without a dent that holds them all. */
export function hullOf(points: readonly Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: readonly Vec2[]): Vec2[] => {
    const kept: Vec2[] = [];
    for (const p of from) {
      while (
        kept.length > 1 &&
        turn(present(kept.at(-2), 'the point before'), present(kept.at(-1), 'the last'), p) <= 1e-9
      ) {
        kept.pop();
      }
      kept.push(p);
    }
    return kept.slice(0, -1);
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half([...sorted].reverse())];
}

const turn = (a: Vec2, b: Vec2, c: Vec2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const inTriangle = (a: Vec2, b: Vec2, c: Vec2, p: Vec2): boolean =>
  turn(a, b, p) >= -1e-12 && turn(b, c, p) >= -1e-12 && turn(c, a, p) >= -1e-12;
const samePoint = (a: Vec2, b: Vec2): boolean => a[0] === b[0] && a[1] === b[1];

/* a polygon with a hole made one that has none, by a cut from the hole to a corner of the polygon that sees it */
function bridged(outer: readonly Vec2[], hole: readonly Vec2[]): Vec2[] {
  let from = 0;
  hole.forEach((p, at) => {
    if (p[0] > (hole[from]?.[0] ?? -Infinity)) {
      from = at;
    }
  });
  const start = present(hole[from], 'the corner of a hole');
  const crosses = (a: Vec2, b: Vec2): boolean =>
    [outer, hole].some(ring =>
      ring.some((c, at) => {
        const d = ring[(at + 1) % ring.length] ?? c;
        if ([c, d].some(one => samePoint(one, a) || samePoint(one, b))) {
          return false;
        }
        return turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;
      }),
    );
  const near = outer
    .map((p, at) => ({ at, p, far: Math.hypot(p[0] - start[0], p[1] - start[1]) }))
    .sort((a, b) => a.far - b.far);
  const to = near.find(one => !crosses(start, one.p)) ?? near[0];
  const at = to?.at ?? 0;
  return [...outer.slice(0, at + 1), ...hole.slice(from), ...hole.slice(0, from + 1), ...outer.slice(at)];
}
/** The triangles of a polygon with holes, each against the clock. */
export function trianglesOf(
  outer: readonly Vec2[],
  holes: ReadonlyArray<readonly Vec2[]> = [],
): Array<[Vec2, Vec2, Vec2]> {
  let ring = againstClock(distinct(outer));
  if (ring.length < 3) {
    return [];
  }
  const cut = holes
    .map(hole => distinct(hole))
    .filter(hole => hole.length > 2)
    .map(hole => againstClock(hole).reverse())
    .sort((a, b) => Math.max(...b.map(p => p[0])) - Math.max(...a.map(p => p[0])));
  for (const hole of cut) {
    ring = bridged(ring, hole);
  }
  const found: Array<[Vec2, Vec2, Vec2]> = [];
  const left = ring;
  let tries = 0;
  let at = 0;
  while (left.length > 3 && tries < left.length) {
    const a = present(left[(at + left.length - 1) % left.length], 'a corner');
    const b = present(left[at % left.length], 'a corner');
    const c = present(left[(at + 1) % left.length], 'a corner');
    const bend = turn(a, b, c);
    const flat = Math.abs(bend) < 1e-12;
    const ear =
      bend > 0 && !left.some(p => !samePoint(p, a) && !samePoint(p, b) && !samePoint(p, c) && inTriangle(a, b, c, p));
    if (ear || flat) {
      if (ear) {
        found.push([a, b, c]);
      }
      left.splice(at % left.length, 1);
      at = at % left.length;
      tries = 0;
    } else {
      at = (at + 1) % left.length;
      tries++;
    }
  }
  const [a, b, c] = left;
  if (left.length === 3 && a && b && c && Math.abs(turn(a, b, c)) > 1e-12) {
    found.push([a, b, c]);
  }
  return found;
}
