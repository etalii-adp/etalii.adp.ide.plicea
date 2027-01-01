/* The shapes the Visualization of a path dependency graph is drawn with: curves cut where they are to end, and the
   ribbons along them, which grow thinner on their way as a branch does. Nothing here draws. */
import type { Point } from '../../../../../../core/client/portal/tool/kit';

/** A curve by its two ends and the two points it bends to. */
export type Curve = readonly [Point, Point, Point, Point];

const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** A point of a curve, from 0 at its beginning to 1 at its end. */
export function pointAt([a, b, c, d]: Curve, t: number): Point {
  const [ab, bc, cd] = [mix(a, b, t), mix(b, c, t), mix(c, d, t)];
  return mix(mix(ab, bc, t), mix(bc, cd, t), t);
}
const text = ({ x, y }: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`;
export const curveLine = ([a, b, c, d]: Curve): string => `M${text(a)}C${text(b)} ${text(c)} ${text(d)}`;

/** The points along a part of a curve. */
export const along = (curve: Curve, parts: number, [from, to]: readonly [number, number] = [0, 1]): Point[] =>
  Array.from({ length: parts + 1 }, (_, at) => pointAt(curve, from + ((to - from) * at) / parts));

const PARTS = 28;
/** The ribbon along a curve up to a share of it, as wide as said where it begins and where it ends. */
export function ribbon(curve: Curve, widths: readonly [number, number], upTo = 1): string {
  const points = along(curve, PARTS, [0, upTo]);
  const sides = points.map((point, at) => {
    const [before, after] = [points[Math.max(0, at - 1)] ?? point, points[Math.min(PARTS, at + 1)] ?? point];
    const [dx, dy] = [after.x - before.x, after.y - before.y];
    const half = (widths[0] + ((widths[1] - widths[0]) * at) / PARTS) / 2 / (Math.hypot(dx, dy) || 1);
    return [
      { x: point.x - dy * half, y: point.y + dx * half },
      { x: point.x + dy * half, y: point.y - dx * half },
    ] as const;
  });
  const left = sides.map(([one]) => text(one));
  const right = sides.map(([, one]) => text(one)).reverse();
  return `M${[...left, ...right].join('L')}Z`;
}
