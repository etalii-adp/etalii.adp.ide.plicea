/* The points of a path: its box, and adding, moving, smoothing and removing one. */
import { type Box, type Point, boxAround } from './matrix';
import { type Segment, curvesOfArc, plus } from './path';
import { present } from '../../../../../core/platform/present';

/* where a curve of one coordinate turns round, between its ends */
function turnsOf(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  if (Math.abs(a) < 1e-12) {
    return Math.abs(b) < 1e-12 ? [] : [-c / b];
  }
  const under = b * b - 4 * a * c;
  return under < 0 ? [] : [(-b + Math.sqrt(under)) / (2 * a), (-b - Math.sqrt(under)) / (2 * a)];
}
const cubicAt = (p0: number, p1: number, p2: number, p3: number, t: number): number =>
  (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
const between = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/* a quadratic curve as a cubic one */
const raised = (from: Point, one: Extract<Segment, { type: 'Q' }>): Extract<Segment, { type: 'C' }> => ({
  type: 'C',
  c1: between(from, one.c, 2 / 3),
  c2: between(one.to, one.c, 2 / 3),
  to: one.to,
});

/** The box around a path, exact for its curves; none for an empty one. */
export function boxOfPath(segments: readonly Segment[]): Box | undefined {
  const points: Point[] = [];
  let here: Point = { x: 0, y: 0 };
  const curve = (one: Extract<Segment, { type: 'C' }>): void => {
    const [x, y] = [
      [here.x, one.c1.x, one.c2.x, one.to.x],
      [here.y, one.c1.y, one.c2.y, one.to.y],
    ] as [[number, number, number, number], [number, number, number, number]];
    for (const t of [...turnsOf(...x), ...turnsOf(...y)]) {
      if (t > 0 && t < 1) {
        points.push({ x: cubicAt(...x, t), y: cubicAt(...y, t) });
      }
    }
    points.push(one.to);
    here = one.to;
  };
  for (const one of segments) {
    if (one.type === 'C') {
      curve(one);
    } else if (one.type === 'Q') {
      curve(raised(here, one));
    } else if (one.type === 'A') {
      for (const part of curvesOfArc(here, one)) {
        if (part.type === 'C') {
          curve(part);
        }
      }
    }
    points.push(one.to);
    here = one.to;
  }
  return boxAround(points);
}

/* ---- the points of a path ----------------------------------------------------------------------------------------- */

/* a point that is dragged: the end of a segment, or one of its handles, with the point a handle belongs to */
export interface PathPoint {
  readonly segment: number;
  readonly part: 'to' | 'c1' | 'c2' | 'c';
  readonly at: Point;
  readonly of?: Point;
}
/** The points of a path, each with its place: the ends of its segments and the handles of its curves. */
export function pointsOf(segments: readonly Segment[]): PathPoint[] {
  const found: PathPoint[] = [];
  let here: Point = { x: 0, y: 0 };
  segments.forEach((one, segment) => {
    if (one.type === 'C') {
      found.push({ segment, part: 'c1', at: one.c1, of: here }, { segment, part: 'c2', at: one.c2, of: one.to });
    } else if (one.type === 'Q') {
      found.push({ segment, part: 'c', at: one.c, of: one.to });
    }
    if (one.type !== 'Z') {
      found.push({ segment, part: 'to', at: one.to });
    }
    here = one.to;
  });
  return found;
}
/* a closing segment ends where its part of the path starts */
function closed(segments: readonly Segment[]): Segment[] {
  let start: Point = { x: 0, y: 0 };
  return segments.map(one => {
    if (one.type === 'M') {
      start = one.to;
    }
    return one.type === 'Z' ? { type: 'Z', to: start } : one;
  });
}
/** A path with one of its points somewhere else; the end of a segment takes the handles beside it along. */
export function withPoint(
  segments: readonly Segment[],
  segment: number,
  part: PathPoint['part'],
  to: Point,
): Segment[] {
  const one = segments[segment];
  if (!one || one.type === 'Z') {
    throw new Error('The path no longer has this point.');
  }
  const now = [...segments];
  if (part !== 'to') {
    now[segment] = { ...one, [part]: to };
    return now;
  }
  const by = { x: to.x - one.to.x, y: to.y - one.to.y };
  now[segment] = one.type === 'C' ? { ...one, c2: plus(one.c2, by), to } : { ...one, to };
  const next = now[segment + 1];
  if (next?.type === 'C') {
    now[segment + 1] = { ...next, c1: plus(next.c1, by) };
  }
  return closed(now);
}
/** A path with a point more, in the middle of a segment (or as far along it as t says), which keeps its shape. */
export function withPointAdded(segments: readonly Segment[], segment: number, t = 0.5): Segment[] {
  const one = segments[segment];
  const from = segments[segment - 1]?.to;
  if (!one || !from || one.type === 'M') {
    throw new Error('A point is added between two points of a path.');
  }
  const now = [...segments];
  if (one.type !== 'A' && one.type !== 'Q' && one.type !== 'C') {
    now.splice(segment, 0, { type: 'L', to: between(from, one.to, t) });
    return now;
  }
  if (one.type === 'A') {
    const curves = curvesOfArc(from, one);
    now.splice(segment, 1, ...curves);
    return curves.length > 1 ? now : withPointAdded(now, segment, t);
  }
  if (one.type === 'Q') {
    const a = between(from, one.c, t);
    const b = between(one.c, one.to, t);
    now.splice(segment, 1, { type: 'Q', c: a, to: between(a, b, t) }, { type: 'Q', c: b, to: one.to });
    return now;
  }
  const [a, b, c] = [between(from, one.c1, t), between(one.c1, one.c2, t), between(one.c2, one.to, t)];
  const [d, e] = [between(a, b, t), between(b, c, t)];
  now.splice(segment, 1, { type: 'C', c1: a, c2: d, to: between(d, e, t) }, { type: 'C', c1: e, c2: c, to: one.to });
  return now;
}
/** The segment of a path that passes nearest to a place, and how far along it that is. */
export function nearest(segments: readonly Segment[], place: Point): { segment: number; t: number } {
  let best = { segment: 1, t: 0.5, far: Infinity };
  segments.forEach((one, segment) => {
    const from = segments[segment - 1]?.to;
    if (!from || one.type === 'M') {
      return;
    }
    for (let i = 1; i < STEPS; i++) {
      const t = i / STEPS;
      const at = alongOf(from, one, t);
      const far = Math.hypot(at.x - place.x, at.y - place.y);
      if (far < best.far) {
        best = { segment, t, far };
      }
    }
  });
  return { segment: best.segment, t: best.t };
}
const STEPS = 40;
/* the place so far along a segment; an arc is taken for the line between its ends */
function alongOf(from: Point, one: Segment, t: number): Point {
  if (one.type === 'Q') {
    return alongOf(from, raised(from, one), t);
  }
  return one.type === 'C'
    ? {
        x: cubicAt(from.x, one.c1.x, one.c2.x, one.to.x, t),
        y: cubicAt(from.y, one.c1.y, one.c2.y, one.to.y, t),
      }
    : between(from, one.to, t);
}
/** A path without one of its points; where it starts a part of the path, the next one starts it. */
export function withoutPoint(segments: readonly Segment[], segment: number): Segment[] {
  const one = segments[segment];
  if (!one || one.type === 'Z') {
    throw new Error('The path no longer has this point.');
  }
  if (segments.filter(each => each.type !== 'Z').length <= 2) {
    throw new Error('A path has two points at least. Delete the path itself instead.');
  }
  const now = [...segments];
  const next = now[segment + 1];
  if (one.type === 'M' && next && next.type !== 'M' && next.type !== 'Z') {
    now.splice(segment, 2, { type: 'M', to: next.to });
  } else if (one.type === 'C' && next?.type === 'C') {
    now.splice(segment, 2, { ...next, c1: one.c1 });
  } else {
    now.splice(segment, 1);
  }
  return closed(now);
}
/** A path whose segment is a curve or a straight line. */
export function withCurve(segments: readonly Segment[], segment: number, curved: boolean): Segment[] {
  const one = segments[segment];
  const from = segments[segment - 1]?.to;
  if (!one || !from || one.type === 'M' || one.type === 'Z') {
    throw new Error('Only what is drawn between two points is a curve or a line.');
  }
  const now = [...segments];
  now[segment] = curved
    ? { type: 'C', c1: between(from, one.to, 1 / 3), c2: between(from, one.to, 2 / 3), to: one.to }
    : { type: 'L', to: one.to };
  return now;
}

/** A smooth path through the places a pointer went, with those left out that hardly change it. */
export function smoothed(points: readonly Point[], slack: number): Segment[] {
  const kept = thinned(points, slack);
  const first = kept[0];
  if (!first) {
    return [];
  }
  const found: Segment[] = [{ type: 'M', to: first }];
  for (let i = 1; i < kept.length; i++) {
    const p0 = kept[i - 2] ?? present(kept[i - 1], 'kept[i - 1]');
    const p1 = present(kept[i - 1], 'kept[i - 1]');
    const p2 = present(kept[i], 'kept[i]');
    const p3 = kept[i + 1] ?? p2;
    found.push({
      type: 'C',
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      to: p2,
    });
  }
  return found;
}
/* the points that are farther than slack from the line between those kept (Douglas and Peucker) */
function thinned(points: readonly Point[], slack: number): Point[] {
  if (points.length < 3) {
    return [...points];
  }
  const first = present(points[0], 'points[0]');
  const last = present(points.at(-1), 'points.at(-1)');
  const length = Math.hypot(last.x - first.x, last.y - first.y);
  let [far, at] = [0, 0];
  points.forEach((one, i) => {
    const away = length
      ? Math.abs((last.x - first.x) * (first.y - one.y) - (first.x - one.x) * (last.y - first.y)) / length
      : Math.hypot(one.x - first.x, one.y - first.y);
    if (away > far) {
      [far, at] = [away, i];
    }
  });
  return far <= slack || !at
    ? [first, last]
    : [...thinned(points.slice(0, at + 1), slack).slice(0, -1), ...thinned(points.slice(at), slack)];
}
