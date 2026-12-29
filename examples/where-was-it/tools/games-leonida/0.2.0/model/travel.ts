/* How somebody gets from one place to another: over the ground as it is, by what they travel with. It knows no roads of
   the game, so it says which way the ground allows, and never which way the road goes. */
import { nth } from '../../../../../core/platform/present';
import type { At } from '../document';
import { cellOf, COLS, type Ground, heightAt, isDry, ROWS, spotOf, STEP } from './ground';
import { apart, between, type Spot } from './shapes';
import type { Base } from './base';
import { driveBetween } from './roads';

export type By = 'car' | 'boat' | 'foot' | 'air';
export interface BySaid {
  readonly by: By;
  readonly name: string;
  readonly icon: string;
  /** Kilometers an hour. */
  readonly speed: number;
}
export const TRAVEL: readonly BySaid[] = [
  { by: 'car', name: 'By car', icon: 'car', speed: 90 },
  { by: 'boat', name: 'By boat', icon: 'sailboat', speed: 60 },
  { by: 'foot', name: 'On foot', icon: 'boot', speed: 9 },
  { by: 'air', name: 'By air', icon: 'helicopter', speed: 200 },
];
export const isBy = (by: string): by is By => TRAVEL.some(one => one.by === by);
export const travelBy = (by: By): BySaid =>
  nth(
    TRAVEL,
    TRAVEL.findIndex(one => one.by === by),
  );

/* how much harder a step is than the same step on flat land */
function toil(ground: Ground, by: By, from: number, to: number, far: number): number {
  const water = nth(ground.shore, to) <= 0;
  if (by === 'boat') {
    if (!water) {
      return Infinity;
    }
    /* away from the shore, where there is room */
    return nth(ground.shore, to) > -12 ? 2 : 1;
  }
  const steep = Math.abs(nth(ground.meters, to) - nth(ground.meters, from)) / (far * STEP * ground.unit);
  return (water ? 9 : 1) + (steep / (by === 'car' ? 0.07 : 0.22)) ** 2;
}
const ROUND = [1, -1, COLS, -COLS, COLS + 1, COLS - 1, 1 - COLS, -COLS - 1];

/* the way with the least toil, by the points of the ground (A*) */
function cheapest(ground: Ground, by: By, from: number, to: number): number[] | undefined {
  const cost = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const [goalX, goalY] = [to % COLS, Math.floor(to / COLS)];
  const left = (cell: number): number => Math.hypot((cell % COLS) - goalX, Math.floor(cell / COLS) - goalY);
  /* a heap: what costs least comes first */
  const heap: Array<readonly [cost: number, cell: number]> = [];
  const put = (value: number, cell: number): void => {
    let at = heap.push([value, cell]) - 1;
    while (at) {
      const up = (at - 1) >> 1;
      if (nth(heap, up)[0] <= value) {
        break;
      }
      heap[at] = nth(heap, up);
      at = up;
    }
    heap[at] = [value, cell];
  };
  const take = (): number => {
    const [, cell] = nth(heap, 0);
    const last = heap.pop();
    if (heap.length && last) {
      let at = 0;
      for (;;) {
        let down = at * 2 + 1;
        if (down >= heap.length) {
          break;
        }
        if (down + 1 < heap.length && nth(heap, down + 1)[0] < nth(heap, down)[0]) {
          down++;
        }
        if (nth(heap, down)[0] >= last[0]) {
          break;
        }
        heap[at] = nth(heap, down);
        at = down;
      }
      heap[at] = last;
    }
    return cell;
  };
  cost[from] = 0;
  put(left(from), from);
  const done = new Uint8Array(COLS * ROWS);
  while (heap.length) {
    const cell = take();
    if (cell === to) {
      const way = [to];
      for (let at = nth(came, to); at >= 0; at = nth(came, at)) {
        way.unshift(at);
      }
      return way;
    }
    if (done[cell]) {
      continue;
    }
    done[cell] = 1;
    const [x, y] = [cell % COLS, Math.floor(cell / COLS)];
    for (const step of ROUND) {
      const next = cell + step;
      const [dx, dy] = [(next % COLS) - x, Math.floor(next / COLS) - y];
      if (next < 0 || next >= cost.length || Math.abs(dx) > 1 || Math.abs(dy) > 1 || done[next]) {
        continue;
      }
      const far = Math.hypot(dx, dy);
      const value = nth(cost, cell) + far * toil(ground, by, cell, next, far);
      if (value < nth(cost, next)) {
        cost[next] = value;
        came[next] = cell;
        put(value + left(next), next);
      }
    }
  }
  return undefined;
}
/* the water nearest to a place, from where a boat leaves */
function waterAt(ground: Ground, cell: number): number {
  const spot = spotOf(cell);
  let [best, near] = [cell, Infinity];
  for (let one = 0; one < ground.shore.length; one++) {
    if (nth(ground.shore, one) < -4) {
      const far = apart(spot, spotOf(one));
      if (far < near) {
        [best, near] = [one, far];
      }
    }
  }
  return best;
}
/* the corners of the points taken off, and never across the shore for a boat */
function smooth(ground: Ground, by: By, way: readonly Spot[]): At[] {
  let line: At[] = way.map(([x, y]) => [x, y]);
  for (let time = 0; time < 6; time++) {
    line = line.map((one, at) => {
      const [before, after] = [line[at - 1], line[at + 1]];
      if (!before || !after) {
        return one;
      }
      const to = between(between(before, after, 0.5), one, 0.5);
      return by === 'boat' && isDry(ground, to) ? one : to;
    });
  }
  return line;
}
const ways = new WeakMap<Ground, Map<string, At[]>>();
/** The way between two places, or nothing where there is none, as for a boat between two lakes. */
export function wayBetween(ground: Ground, by: By, from: Spot, to: Spot): At[] | undefined {
  if (by === 'air') {
    const steps = Math.max(1, Math.ceil(apart(from, to) / (STEP * 2)));
    return Array.from({ length: steps + 1 }, (_, at) => between(from, to, at / steps));
  }
  const held = ways.get(ground) ?? new Map<string, At[]>();
  ways.set(ground, held);
  const key = [by, ...from, ...to].join();
  let way = held.get(key);
  if (!way) {
    let [start, end] = [cellOf(from), cellOf(to)];
    if (by === 'boat') {
      [start, end] = [waterAt(ground, start), waterAt(ground, end)];
    }
    const cells = cheapest(ground, by, start, end);
    if (!cells) {
      return undefined;
    }
    const line = smooth(ground, by, cells.map(spotOf));
    /* a boat ends where the water does */
    way = by === 'boat' ? line : [[from[0], from[1]], ...line.slice(1, -1), [to[0], to[1]]];
    held.set(key, way);
  }
  return way;
}

export interface Trip {
  readonly points: readonly At[];
  /** How far each point is along the way, in kilometers, and how high it is, in meters. */
  readonly far: readonly number[];
  readonly high: readonly number[];
  readonly km: number;
  readonly climbs: number;
  readonly minutes: number;
  /** Between which two stops there is no way. */
  readonly gap?: number;
  /** The roads with a name a car takes, where the map has roads. */
  readonly over?: readonly string[];
}
/** The whole trip along some stops: its way, how far and how high it goes, and how long it takes. A car goes over the
    roads of the base map where the map has one, and over the ground as it allows where it has none. */
export function tripOf(ground: Ground, by: By, stops: readonly Spot[], base?: Base): Trip {
  const points: At[] = [];
  let gap: number | undefined;
  let driven = 0;
  const over: string[] = [];
  const roads = by === 'car' && base?.roads.length ? base : undefined;
  stops.slice(1).forEach((to, at) => {
    const drive = roads && driveBetween(roads, ground.unit, nth(stops, at), to);
    if (drive) {
      driven += drive.minutes;
      over.push(...drive.over.filter(name => !over.includes(name)));
    }
    const way = drive?.points ?? (roads ? undefined : wayBetween(ground, by, nth(stops, at), to));
    if (way) {
      points.push(...(points.length ? way.slice(1) : way));
    } else {
      gap ??= at;
    }
  });
  const far: number[] = [];
  let [km, climbs] = [0, 0];
  const high = points.map(point => heightAt(ground, point));
  points.forEach((point, at) => {
    if (at) {
      km += (apart(nth(points, at - 1), point) * ground.unit) / 1000;
      climbs += Math.max(0, nth(high, at) - nth(high, at - 1));
    }
    far.push(km);
  });
  const minutes = roads ? driven : (km / travelBy(by).speed) * 60;
  return {
    points,
    far,
    high,
    km,
    climbs: Math.round(climbs),
    minutes,
    ...(gap === undefined ? {} : { gap }),
    ...(roads ? { over } : {}),
  };
}
/** The order to see some places in without going back and forth, beginning with the first. */
export function inOrder<T extends { readonly at: Spot }>(places: readonly T[]): T[] {
  const left = [...places];
  const out = left.splice(0, 1);
  while (left.length) {
    const last = nth(out, out.length - 1);
    const next = left.reduce(
      (best, one, at) => (apart(one.at, last.at) < apart(nth(left, best).at, last.at) ? at : best),
      0,
    );
    out.push(...left.splice(next, 1));
  }
  /* where two legs cross, the part between them is gone the other way round */
  for (let better = true; better;) {
    better = false;
    for (let a = 1; a < out.length - 1; a++) {
      for (let b = a + 1; b < out.length; b++) {
        const [p, q, r, s] = [nth(out, a - 1).at, nth(out, a).at, nth(out, b).at, out[b + 1]?.at];
        const was = apart(p, q) + (s ? apart(r, s) : 0);
        if (apart(p, r) + (s ? apart(q, s) : 0) < was - 1e-6) {
          out.splice(a, b - a + 1, ...out.slice(a, b + 1).reverse());
          better = true;
        }
      }
    }
  }
  return out;
}
