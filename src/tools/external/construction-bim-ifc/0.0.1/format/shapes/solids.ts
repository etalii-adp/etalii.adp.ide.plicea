/* Solids as the polygons of their surface, each flat, without a dent, and seen from outside against the clock; and what
   is left of one where another is taken from it, as a wall has a hole where its window is. The cutting is the known one
   with a tree of planes (binary space partitioning): each polygon of one solid is cut by the planes of the other, and
   what is inside is dropped. */
import {
  add,
  areaOf,
  cross,
  distinct,
  dot,
  less,
  placedAt,
  trianglesOf,
  unit,
  type Placement,
  type Vec2,
  type Vec3,
} from './vectors';

export type Face = readonly Vec3[];
/** A flat outline with the holes in it. */
export interface Outline {
  readonly outer: readonly Vec2[];
  readonly holes: ReadonlyArray<readonly Vec2[]>;
}

/** The faces of an outline moved along a direction, from a placement whose x and y the outline lies in. */
export function extruded({ outer, holes }: Outline, at: Placement, along: Vec3, depth: number): Face[] {
  const way = unit(along);
  const by: Vec3 = [way[0] * depth, way[1] * depth, way[2] * depth];
  if (Math.abs(by[2]) < 1e-9) {
    return [];
  }
  const up = by[2] > 0;
  const faces: Vec3[][] = [];
  const put = (points: readonly Vec3[]): void => {
    faces.push((up ? points : [...points].reverse()).map(p => placedAt(at, p)));
  };
  for (const [a, b, c] of trianglesOf(outer, holes)) {
    put([
      [c[0], c[1], 0],
      [b[0], b[1], 0],
      [a[0], a[1], 0],
    ]);
    put([
      [a[0] + by[0], a[1] + by[1], by[2]],
      [b[0] + by[0], b[1] + by[1], by[2]],
      [c[0] + by[0], c[1] + by[1], by[2]],
    ]);
  }
  const side = (ring: readonly Vec2[], isHole: boolean): void => {
    const points = distinct(ring);
    const against = areaOf(points) > 0;
    const run = against === isHole ? [...points].reverse() : points;
    run.forEach((a, index) => {
      const b = run[(index + 1) % run.length] ?? a;
      put([
        [a[0], a[1], 0],
        [b[0], b[1], 0],
        [b[0] + by[0], b[1] + by[1], by[2]],
        [a[0] + by[0], a[1] + by[1], by[2]],
      ]);
    });
  };
  side(outer, false);
  for (const hole of holes) {
    side(hole, true);
  }
  return faces;
}
/** The normal of a flat polygon, by all its corners. */
export function normalOf(face: Face): Vec3 {
  let sum: Vec3 = [0, 0, 0];
  face.forEach((a, at) => {
    sum = add(sum, cross(a, face[(at + 1) % face.length] ?? a));
  });
  return unit(sum);
}
/** The faces of a flat polygon with holes that stands anywhere, without a dent. */
export function flatFaces(outer: Face, holes: readonly Face[] = []): Face[] {
  if (!holes.length && outer.length === 3) {
    return [outer];
  }
  const z = normalOf(outer);
  const [first] = outer;
  if (!first) {
    return [];
  }
  const x = unit(cross(Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], z));
  const at: Placement = { x, y: cross(z, x), z, o: first };
  const flat = (face: Face): Vec2[] =>
    face.map(p => {
      const d = less(p, first);
      return [dot(d, at.x), dot(d, at.y)];
    });
  return trianglesOf(flat(outer), holes.map(flat)).map(three => three.map(p => placedAt(at, [p[0], p[1], 0])));
}
/** How much is inside the faces of a closed solid. */
export const volumeOf = (faces: readonly Face[]): number =>
  Math.abs(
    faces.reduce((sum, face) => {
      const [a] = face;
      if (!a) {
        return sum;
      }
      let part = 0;
      for (let at = 1; at + 1 < face.length; at++) {
        part += dot(a, cross(face[at] ?? a, face[at + 1] ?? a));
      }
      return sum + part / 6;
    }, 0),
  );

/* ---- cutting ---- */

/* how near a plane a corner counts as on it, in meters */
const NEAR = 1e-5;
interface Plane {
  readonly n: Vec3;
  readonly w: number;
}
interface Cut {
  readonly points: Face;
  readonly plane: Plane;
}
const planeOf = (points: Face): Plane => {
  const n = normalOf(points);
  const [first = [0, 0, 0] as const] = points;
  return { n, w: dot(n, first) };
};
const flipped = ({ points, plane }: Cut): Cut => ({
  points: [...points].reverse(),
  plane: { n: [-plane.n[0], -plane.n[1], -plane.n[2]], w: -plane.w },
});
/* a polygon cut by a plane, its parts put in the list of the side they are on */
function split(plane: Plane, cut: Cut, flat: { front: Cut[]; back: Cut[] }, front: Cut[], back: Cut[]): void {
  const sides = cut.points.map(p => {
    const far = dot(plane.n, p) - plane.w;
    return far < -NEAR ? -1 : far > NEAR ? 1 : 0;
  });
  const before = sides.includes(1);
  const behind = sides.includes(-1);
  if (!before && !behind) {
    (dot(plane.n, cut.plane.n) > 0 ? flat.front : flat.back).push(cut);
  } else if (!behind) {
    front.push(cut);
  } else if (!before) {
    back.push(cut);
  } else {
    const [f, b]: [Vec3[], Vec3[]] = [[], []];
    cut.points.forEach((p, at) => {
      const next = (at + 1) % cut.points.length;
      const q = cut.points[next] ?? p;
      const [here, there] = [sides[at] ?? 0, sides[next] ?? 0];
      if (here >= 0) {
        f.push(p);
      }
      if (here <= 0) {
        b.push(p);
      }
      if (here * there < 0) {
        const way = less(q, p);
        const share = (plane.w - dot(plane.n, p)) / dot(plane.n, way);
        const on: Vec3 = [p[0] + way[0] * share, p[1] + way[1] * share, p[2] + way[2] * share];
        f.push(on);
        b.push(on);
      }
    });
    if (f.length > 2) {
      front.push({ points: f, plane: cut.plane });
    }
    if (b.length > 2) {
      back.push({ points: b, plane: cut.plane });
    }
  }
}
/* a tree of planes with the polygons on each */
class Tree {
  private plane: Plane | undefined;
  private front: Tree | undefined;
  private back: Tree | undefined;
  private held: Cut[] = [];
  constructor(cuts: readonly Cut[] = []) {
    this.build(cuts);
  }
  invert(): void {
    this.held = this.held.map(flipped);
    if (this.plane) {
      const { n, w } = this.plane;
      this.plane = { n: [-n[0], -n[1], -n[2]], w: -w };
    }
    this.front?.invert();
    this.back?.invert();
    [this.front, this.back] = [this.back, this.front];
  }
  /* what of some polygons is outside the solid of this tree */
  outside(cuts: readonly Cut[]): Cut[] {
    if (!this.plane) {
      return [...cuts];
    }
    const [front, back]: [Cut[], Cut[]] = [[], []];
    for (const cut of cuts) {
      split(this.plane, cut, { front, back }, front, back);
    }
    return [...(this.front ? this.front.outside(front) : front), ...(this.back ? this.back.outside(back) : [])];
  }
  clipTo(other: Tree): void {
    this.held = other.outside(this.held);
    this.front?.clipTo(other);
    this.back?.clipTo(other);
  }
  all(): Cut[] {
    return [...this.held, ...(this.front?.all() ?? []), ...(this.back?.all() ?? [])];
  }
  build(cuts: readonly Cut[]): void {
    const [first] = cuts;
    if (!first) {
      return;
    }
    this.plane ??= first.plane;
    const [front, back]: [Cut[], Cut[]] = [[], []];
    for (const cut of cuts) {
      split(this.plane, cut, { front: this.held, back: this.held }, front, back);
    }
    if (front.length) {
      this.front ??= new Tree();
      this.front.build(front);
    }
    if (back.length) {
      this.back ??= new Tree();
      this.back.build(back);
    }
  }
}
const cutsOf = (faces: readonly Face[]): Cut[] =>
  faces.filter(face => face.length > 2).map(points => ({ points, plane: planeOf(points) }));
/* a solid of more faces than this is shown uncut: the tree of its planes would take too long */
const MOST = 2500;
/** Whether two solids are small enough to be cut by each other. */
export const isCuttable = (a: readonly Face[], b: readonly Face[]): boolean => a.length <= MOST && b.length <= MOST;

/** What is left of a solid once another is taken from it. */
export function taken(from: readonly Face[], away: readonly Face[]): Face[] {
  if (!from.length || !away.length || !meet(from, away)) {
    return [...from];
  }
  const a = new Tree(cutsOf(from));
  const b = new Tree(cutsOf(away));
  a.invert();
  a.clipTo(b);
  b.clipTo(a);
  b.invert();
  b.clipTo(a);
  b.invert();
  a.build(b.all());
  a.invert();
  return a.all().map(one => one.points);
}
/** What two solids have in common. */
export function shared(one: readonly Face[], other: readonly Face[]): Face[] {
  const a = new Tree(cutsOf(one));
  const b = new Tree(cutsOf(other));
  a.invert();
  b.clipTo(a);
  b.invert();
  a.clipTo(b);
  b.clipTo(a);
  a.build(b.all());
  a.invert();
  return a.all().map(cut => cut.points);
}

export interface Bounds {
  readonly least: Vec3;
  readonly most: Vec3;
}
/** The box around some faces; nothing where there are none. */
export function boundsOf(faces: readonly Face[]): Bounds | undefined {
  const least: [number, number, number] = [Infinity, Infinity, Infinity];
  const most: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const face of faces) {
    for (const p of face) {
      for (const at of [0, 1, 2] as const) {
        least[at] = Math.min(least[at], p[at]);
        most[at] = Math.max(most[at], p[at]);
      }
    }
  }
  return least[0] <= most[0] ? { least, most } : undefined;
}
function meet(a: readonly Face[], b: readonly Face[]): boolean {
  const [one, other] = [boundsOf(a), boundsOf(b)];
  return (
    !!one &&
    !!other &&
    ([0, 1, 2] as const).every(at => one.least[at] < other.most[at] - NEAR && other.least[at] < one.most[at] - NEAR)
  );
}
