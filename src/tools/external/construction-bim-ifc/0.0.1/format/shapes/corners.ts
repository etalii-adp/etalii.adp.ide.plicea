/* How two walls that meet at a corner are cut, so that they fill it. */
import type { WallFrame } from './frames';
import { placedAt, seenFrom, type Vec2, type Vec3 } from './vectors';

export const square = ({ length, from, to }: WallFrame): Vec2[] => [
  [0, from],
  [length, from],
  [length, to],
  [0, to],
];
/* how far along its line each side of a wall ends where it meets another wall at a corner; nothing where the two run on
   in one line, or meet so sharply that the corner would be a spike */
export function mitred(
  one: WallFrame,
  which: number,
  other: WallFrame,
  theirs: number,
): { from: number; to: number } | undefined {
  const out = (at: WallFrame, end: number): Vec2 =>
    end === 0 ? [at.frame.x[0], at.frame.x[1]] : [-at.frame.x[0], -at.frame.x[1]];
  const [u, v] = [out(one, which), out(other, theirs)];
  const bend = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(bend) < 0.17) {
    return undefined;
  }
  /* a side of the other wall, by which side of the way out of the corner it is on: a point on it and its way */
  const side = (at: WallFrame, end: number, left: boolean): Vec3 => {
    const y = (end === 0) === left ? at.to : at.from;
    return placedAt(at.frame, [end === 0 ? 0 : at.length, y, 0]);
  };
  const meets = (y: number, left: boolean): number | undefined => {
    /* the left of the one meets the right of the other */
    const p = seenFrom(one.frame, side(other, theirs, !left));
    const way = [v[0] * one.frame.x[0] + v[1] * one.frame.x[1], v[0] * one.frame.y[0] + v[1] * one.frame.y[1]] as const;
    return Math.abs(way[1]) < 1e-6 ? undefined : p[0] + (way[0] * (y - p[1])) / way[1];
  };
  /* seen out of the start of a wall its left is where y is high; seen out of its end, where y is low */
  const from = meets(one.from, which !== 0);
  const to = meets(one.to, which === 0);
  const most = 6 * Math.max(one.to - one.from, other.to - other.from);
  const end = which === 0 ? 0 : one.length;
  const other0 = which === 0 ? one.length : 0;
  return from === undefined ||
    to === undefined ||
    Math.abs(from - end) > most ||
    Math.abs(to - end) > most ||
    Math.abs(from - other0) < 0.01 ||
    Math.abs(to - other0) < 0.01 ||
    (which === 0 ? Math.max(from, to) >= one.length : Math.min(from, to) <= 0)
    ? undefined
    : { from, to };
}
