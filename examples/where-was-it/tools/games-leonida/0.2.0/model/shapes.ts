/* Points, shores and distances on the sketch. */
import { nth } from '../../../../../core/platform/present';
import type { At } from '../document';

export type Spot = readonly [x: number, y: number];
export const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const between = (a: Spot, b: Spot, part: number): At => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
];

/* the same number between 0 and 1 for the same place, wherever it is drawn */
const chance = (x: number, y: number): number => {
  const wild = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};
/* a shore between two points is no straight line: its middle is moved aside a little, and so is that of each half */
function crooked(a: Spot, b: Spot, deep: number, out: At[]): void {
  const long = apart(a, b);
  if (!deep || long < 9) {
    out.push([a[0], a[1]]);
    return;
  }
  const aside = (chance((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) - 0.5) * long * 0.3;
  const [x, y] = between(a, b, 0.5);
  const middle: Spot = [x - ((b[1] - a[1]) / long) * aside, y + ((b[0] - a[0]) / long) * aside];
  crooked(a, middle, deep - 1, out);
  crooked(middle, b, deep - 1, out);
}
/** The shore as it is drawn: round through the points that were given, and as crooked as a shore is. */
export function shoreOf(points: readonly Spot[]): At[] {
  const count = points.length;
  const round: At[] = [];
  for (let at = 0; at < count; at++) {
    const [p, q, r, s] = [-1, 0, 1, 2].map(by => nth(points, (at + by + count) % count)) as [Spot, Spot, Spot, Spot];
    for (const t of [0, 0.34, 0.67]) {
      const by = (i: 0 | 1): number =>
        0.5 *
        (2 * q[i] +
          (r[i] - p[i]) * t +
          (2 * p[i] - 5 * q[i] + 4 * r[i] - s[i]) * t * t +
          (3 * q[i] - p[i] - 3 * r[i] + s[i]) * t * t * t);
      round.push([by(0), by(1)]);
    }
  }
  const out: At[] = [];
  round.forEach((one, at) => {
    crooked(one, nth(round, (at + 1) % round.length), 4, out);
  });
  return out;
}
/** Whether a place is within a shore. */
export function inside(shore: readonly Spot[], [x, y]: Spot): boolean {
  let within = false;
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [a, b] = [nth(shore, i), nth(shore, j)];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      within = !within;
    }
  }
  return within;
}
/** How far a place is from a line through some points; round where the last leads to the first again. */
export function fromLine(line: readonly Spot[], spot: Spot, round = false): number {
  let near = Infinity;
  for (let i = round ? 0 : 1; i < line.length; i++) {
    const [a, b] = [nth(line, (i + line.length - 1) % line.length), nth(line, i)];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const long = dx * dx + dy * dy;
    const part = long ? Math.max(0, Math.min(1, ((spot[0] - a[0]) * dx + (spot[1] - a[1]) * dy) / long)) : 0;
    near = Math.min(near, Math.hypot(a[0] + dx * part - spot[0], a[1] + dy * part - spot[1]));
  }
  return line.length === 1 ? apart(nth(line, 0), spot) : near;
}
export const kmSaid = (km: number): string => (km < 10 ? km.toFixed(1) : String(Math.round(km))) + ' km';
