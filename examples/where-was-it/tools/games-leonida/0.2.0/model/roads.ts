/* The roads of a base map as a net, and the quickest way over it by car: along the real streets, faster on a highway
   than in a lane. Where two roads have a point in common, a car can turn from one into the other. */
import { nth } from '../../../../../core/platform/present';
import type { At } from '../document';
import type { Base, RoadSize } from './base';
import type { Spot } from './shapes';

/** Kilometers an hour on a road of each size. */
export const SPEEDS: Readonly<Record<RoadSize, number>> = { 0: 110, 1: 70, 2: 50, 3: 25 };
interface Net {
  /** x and y of every crossing and bend, two numbers each. */
  readonly at: number[];
  /** For every point the points next to it, each with the road it goes over: point, road, point, road. */
  readonly next: number[][];
  readonly roads: Base['roads'];
  /** The points in squares of the sketch, to find the nearest. */
  readonly squares: Map<number, number[]>;
  /** Which points hang together: the same number for points a car can get between; 0 is the largest such part. */
  readonly part: Int32Array;
}
const SQUARE = 8;
const squareOf = (x: number, y: number): number => Math.floor(x / SQUARE) * 4096 + Math.floor(y / SQUARE);
const nets = new WeakMap<Base, Net>();
function netOf(base: Base): Net {
  let net = nets.get(base);
  if (!net) {
    const [at, next]: [number[], number[][]] = [[], []];
    const known = new Map<string, number>();
    const squares = new Map<number, number[]>();
    const point = (x: number, y: number): number => {
      const key = `${x},${y}`;
      let found = known.get(key);
      if (found === undefined) {
        found = next.push([]) - 1;
        at.push(x, y);
        known.set(key, found);
        const square = squareOf(x, y);
        squares.set(square, [...(squares.get(square) ?? []), found]);
      }
      return found;
    };
    base.roads.forEach((road, index) => {
      for (let end = 2; end < road.points.length; end += 2) {
        const from = point(nth(road.points, end - 2), nth(road.points, end - 1));
        const to = point(nth(road.points, end), nth(road.points, end + 1));
        nth(next, from).push(to, index);
        nth(next, to).push(from, index);
      }
    });
    net = { at, next, roads: base.roads, squares, part: partsOf(next) };
    nets.set(base, net);
  }
  return net;
}
/* which points hang together, the largest part first */
function partsOf(next: readonly number[][]): Int32Array {
  const part = new Int32Array(next.length).fill(-1);
  const sizes: number[] = [];
  for (let from = 0; from < next.length; from++) {
    if (nth(part, from) < 0) {
      const todo = [from];
      part[from] = sizes.length;
      let size = 0;
      while (todo.length) {
        const around = nth(next, todo.pop() as number);
        size++;
        for (let at = 0; at < around.length; at += 2) {
          if (nth(part, nth(around, at)) < 0) {
            part[nth(around, at)] = sizes.length;
            todo.push(nth(around, at));
          }
        }
      }
      sizes.push(size);
    }
  }
  const largest = sizes.indexOf(Math.max(...sizes));
  return part.map(one => (one === largest ? 0 : one === 0 ? largest : one));
}
/* the point of the net that is nearest to a place, of all or of the largest part alone: looked for in wider and wider
   rings of squares */
function nearest(net: Net, [x, y]: Spot, main = false): number | undefined {
  let [best, near] = [-1, Infinity];
  for (let ring = 0; ring < 60 && (best < 0 || ring * SQUARE < near + SQUARE); ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) {
          for (const one of net.squares.get(squareOf(x + dx * SQUARE, y + dy * SQUARE)) ?? []) {
            const far = Math.hypot(nth(net.at, one * 2) - x, nth(net.at, one * 2 + 1) - y);
            if (far < near && !(main && nth(net.part, one))) {
              [best, near] = [one, far];
            }
          }
        }
      }
    }
  }
  return best < 0 ? undefined : best;
}
export interface Drive {
  readonly points: At[];
  readonly minutes: number;
  /** The roads with a name it goes over, the longest stretches first. */
  readonly over: string[];
}
const drives = new WeakMap<Base, Map<string, Drive | null>>();
/** The quickest way by car between two places over the roads of a base map, which is so many meters to a step; nothing
    where no road leads from the one to the other. */
export function driveBetween(base: Base, unit: number, from: Spot, to: Spot): Drive | undefined {
  const held = drives.get(base) ?? new Map<string, Drive | null>();
  drives.set(base, held);
  const key = [...from, ...to].join();
  if (!held.has(key)) {
    held.set(key, quickest(netOf(base), unit, from, to) ?? null);
  }
  return held.get(key) ?? undefined;
}
function quickest(net: Net, unit: number, from: Spot, to: Spot): Drive | undefined {
  let [start, goal] = [nearest(net, from), nearest(net, to)];
  /* a lane that leads nowhere is left for the roads that hang together */
  if (start !== undefined && goal !== undefined && nth(net.part, start) !== nth(net.part, goal)) {
    [start, goal] = [nearest(net, from, true), nearest(net, to, true)];
  }
  if (start === undefined || goal === undefined) {
    return undefined;
  }
  const count = net.next.length;
  const cost = new Float64Array(count).fill(Infinity);
  const [came, by] = [new Int32Array(count).fill(-1), new Int32Array(count).fill(-1)];
  /* a heap: what takes least time comes first */
  const heap: Array<readonly [cost: number, point: number]> = [];
  const put = (value: number, point: number): void => {
    let at = heap.push([value, point]) - 1;
    while (at) {
      const up = (at - 1) >> 1;
      if (nth(heap, up)[0] <= value) {
        break;
      }
      heap[at] = nth(heap, up);
      at = up;
    }
    heap[at] = [value, point];
  };
  const take = (): readonly [number, number] => {
    const first = nth(heap, 0);
    const last = heap.pop() as readonly [number, number];
    if (heap.length) {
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
    return first;
  };
  cost[start] = 0;
  put(0, start);
  while (heap.length) {
    const [spent, point] = take();
    if (point === goal) {
      break;
    }
    if (spent > nth(cost, point)) {
      continue;
    }
    const around = nth(net.next, point);
    for (let at = 0; at < around.length; at += 2) {
      const [other, road] = [nth(around, at), nth(around, at + 1)];
      const meters =
        Math.hypot(
          nth(net.at, other * 2) - nth(net.at, point * 2),
          nth(net.at, other * 2 + 1) - nth(net.at, point * 2 + 1),
        ) * unit;
      /* minutes: meters by kilometers an hour */
      const takes = spent + (meters / 1000 / SPEEDS[nth(net.roads, road).size]) * 60;
      if (takes < nth(cost, other)) {
        cost[other] = takes;
        came[other] = point;
        by[other] = road;
        put(takes, other);
      }
    }
  }
  if (!Number.isFinite(nth(cost, goal))) {
    return undefined;
  }
  const points: At[] = [];
  const meters = new Map<string, number>();
  for (let point = goal; point >= 0; point = nth(came, point)) {
    points.unshift([nth(net.at, point * 2), nth(net.at, point * 2 + 1)]);
    const before = nth(came, point);
    const name = before >= 0 ? nth(net.roads, nth(by, point)).name : undefined;
    if (name && before >= 0) {
      const far = Math.hypot(
        nth(net.at, before * 2) - nth(net.at, point * 2),
        nth(net.at, before * 2 + 1) - nth(net.at, point * 2 + 1),
      );
      meters.set(name, (meters.get(name) ?? 0) + far * unit);
    }
  }
  const over = [...meters]
    .filter(([, far]) => far > 150)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
  return { points: [[from[0], from[1]], ...points, [to[0], to[1]]], minutes: nth(cost, goal), over };
}
