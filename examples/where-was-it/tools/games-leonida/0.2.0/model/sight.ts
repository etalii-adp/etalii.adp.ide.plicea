/* What can be seen from where. Two places see each other, so where a tower is seen from is also what is seen from the
   tower. */
import { nth } from '../../../../../core/platform/present';
import { COLS, type Ground, heightAt, ROWS, spotOf, STEP } from './ground';
import type { Spot } from './shapes';

/** How high somebody looks from, in meters. */
export const EYES = 2;
const seen = new WeakMap<Ground, Map<string, Uint8Array>>();

function lookFrom(ground: Ground, from: Spot, above: number): Uint8Array {
  const out = new Uint8Array(COLS * ROWS);
  const eye = heightAt(ground, from) + above;
  const [x, y] = [from[0] / STEP, from[1] / STEP];
  for (let cell = 0; cell < out.length; cell++) {
    const [col, row] = [cell % COLS, Math.floor(cell / COLS)];
    const [dx, dy] = [col - x, row - y];
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
    const there = nth(ground.meters, cell) + EYES;
    let free = true;
    for (let step = 1; step < steps && free; step++) {
      const part = step / steps;
      const at = Math.round(y + dy * part) * COLS + Math.round(x + dx * part);
      free = nth(ground.meters, at) <= eye + (there - eye) * part;
    }
    out[cell] = free ? 1 : 0;
  }
  return out;
}
/** For each point of the ground, whether it is seen from a place, by somebody or something so many meters above it. */
export function sightFrom(ground: Ground, from: Spot, above = EYES): Uint8Array {
  const held = seen.get(ground) ?? new Map<string, Uint8Array>();
  seen.set(ground, held);
  const key = `${from.join()},${above}`;
  let sight = held.get(key);
  if (!sight) {
    sight = lookFrom(ground, from, above);
    held.set(key, sight);
  }
  return sight;
}
/** How much of the land a set of points is, in square kilometers. */
export function landOf(ground: Ground, points: Uint8Array): number {
  let count = 0;
  for (let cell = 0; cell < points.length; cell++) {
    count += nth(points, cell) && nth(ground.shore, cell) > 0 ? 1 : 0;
  }
  return (count * (STEP * ground.unit) ** 2) / 1e6;
}
/** The middle of the largest part of a set of points that hangs together, or nothing where it is empty. */
export function heartOf(points: Uint8Array): Spot | undefined {
  const had = new Uint8Array(points.length);
  let best: number[] = [];
  for (let first = 0; first < points.length; first++) {
    if (!points[first] || had[first]) {
      continue;
    }
    const part = [first];
    had[first] = 1;
    for (let at = 0; at < part.length; at++) {
      const cell = nth(part, at);
      for (const by of [1, -1, COLS, -COLS]) {
        const next = cell + by;
        if (points[next] && !had[next]) {
          had[next] = 1;
          part.push(next);
        }
      }
    }
    best = part.length > best.length ? part : best;
  }
  if (!best.length) {
    return undefined;
  }
  const spots = best.map(spotOf);
  const [x, y] = [0, 1].map(i => spots.reduce((sum, one) => sum + nth(one, i), 0) / spots.length) as [number, number];
  /* the point of it nearest its middle, as a ring has none there */
  return spots.reduce(
    (near, one) => (Math.hypot(one[0] - x, one[1] - y) < Math.hypot(near[0] - x, near[1] - y) ? one : near),
    nth(spots, 0),
  );
}
