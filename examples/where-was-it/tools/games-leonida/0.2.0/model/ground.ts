/* The ground, worked out from what is known of it: the shores, and the heights that somebody measured or guessed. Between
   those it is as smooth as it can be, so a new height lifts the ground around it and leaves the rest as it was. */
import { nth } from '../../../../../core/platform/present';
import { type At, TALL, type ToolDocument, WIDTH } from '../document';
import { apart, fromLine, inside, shoreOf, type Spot } from './shapes';

/** How far apart the points are that the ground is worked out for. */
export const STEP = 5;
export const COLS = WIDTH / STEP + 1;
export const ROWS = TALL / STEP + 1;
/** How far a height is felt where no other one is near. */
const REACH = 120;
export interface Ground {
  readonly shores: ReadonlyArray<{ readonly id: string; readonly lake: boolean; readonly points: At[] }>;
  /** How high each point is, in meters; the water is 0. */
  readonly meters: Float32Array;
  /** How far each point is from the nearest shore: above 0 on land, below 0 in the water. */
  readonly shore: Float32Array;
  readonly highest: number;
  /** How many meters one step of the sketch is in the game. */
  readonly unit: number;
}
type Known = Pick<ToolDocument, 'land' | 'heights' | 'wide'>;

export const cellOf = ([x, y]: Spot): number =>
  Math.max(0, Math.min(ROWS - 1, Math.round(y / STEP))) * COLS + Math.max(0, Math.min(COLS - 1, Math.round(x / STEP)));
export const spotOf = (cell: number): At => [(cell % COLS) * STEP, Math.floor(cell / COLS) * STEP];

/* what stands at each middle, so that together they are as high as is known: a row of equations, solved */
function solved(rows: Float64Array[]): Float64Array {
  const count = rows.length;
  for (let at = 0; at < count; at++) {
    let best = at;
    for (let row = at + 1; row < count; row++) {
      if (Math.abs(nth(nth(rows, row), at)) > Math.abs(nth(nth(rows, best), at))) {
        best = row;
      }
    }
    [rows[at], rows[best]] = [nth(rows, best), nth(rows, at)];
    const lead = nth(rows, at);
    const by = nth(lead, at);
    if (Math.abs(by) < 1e-9) {
      continue;
    }
    for (let row = at + 1; row < count; row++) {
      const one = nth(rows, row);
      const part = nth(one, at) / by;
      if (part) {
        for (let col = at; col <= count; col++) {
          one[col] = nth(one, col) - part * nth(lead, col);
        }
      }
    }
  }
  const out = new Float64Array(count);
  for (let at = count - 1; at >= 0; at--) {
    const row = nth(rows, at);
    let left = nth(row, count);
    for (let col = at + 1; col < count; col++) {
      left -= nth(row, col) * nth(out, col);
    }
    out[at] = Math.abs(nth(row, at)) < 1e-9 ? 0 : left / nth(row, at);
  }
  return out;
}
const pull = (a: Spot, b: Spot): number => -Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + 60);

const shored = new Map<string, { shores: Ground['shores']; shore: Float32Array }>();
/* the shores are worked out once for the same land: a height that changes leaves them as they are */
function shoresOf(known: Known): { shores: Ground['shores']; shore: Float32Array } {
  const key = JSON.stringify(known.land);
  let held = shored.get(key);
  if (!held) {
    held = shoresFor(known);
    shored.set(key, held);
    if (shored.size > 3) {
      shored.delete(shored.keys().next().value ?? '');
    }
  }
  return held;
}
function shoresFor(known: Known): { shores: Ground['shores']; shore: Float32Array } {
  const shores = known.land
    .filter(one => one.shore.length > 2)
    .map(one => ({ id: one.id, lake: !!one.lake, points: one.exact ? one.shore : shoreOf(one.shore) }));
  const shore = new Float32Array(COLS * ROWS);
  /* only every other point of a long shore is measured to: it is drawn finer than the ground is worked out */
  const lines = shores.map(one => (one.points.length < 40 ? one.points : one.points.filter((_, at) => at % 2 === 0)));
  for (let cell = 0; cell < shore.length; cell++) {
    const spot = spotOf(cell);
    let [near, dry] = [Infinity, false];
    shores.forEach((one, at) => {
      const line = nth(lines, at);
      near = Math.min(near, fromLine(line, spot, true));
      if (inside(line, spot)) {
        dry = !one.lake;
      }
    });
    shore[cell] = dry ? near : -near;
  }
  return { shores, shore };
}
function groundOf(known: Known): Ground {
  const { shores, shore } = shoresOf(known);
  const taken: Array<{ at: Spot; meters: number }> = [];
  for (const { at, meters } of known.heights) {
    if (!taken.some(one => apart(one.at, at) < 1)) {
      taken.push({ at, meters });
    }
  }
  const measured = [...taken];
  /* the shore is as high as the water, and land nobody said anything of is flat */
  for (const { points } of shores) {
    let went = Infinity;
    points.forEach((point, at) => {
      went += at ? apart(nth(points, at - 1), point) : 0;
      if (went > 52 && measured.some(one => apart(one.at, point) < REACH * 2.2)) {
        went = 0;
        taken.push({ at: point, meters: 0 });
      }
    });
  }
  for (let y = 25; y < TALL; y += 60) {
    for (let x = 30; x < WIDTH; x += 60) {
      const near = Math.min(Infinity, ...measured.map(one => apart(one.at, [x, y])));
      if (near > REACH && near < REACH * 2.2 && nth(shore, cellOf([x, y])) > 25) {
        taken.push({ at: [x, y], meters: 4 });
      }
    }
  }
  const strong = solved(
    taken.map((one, at) => {
      const row = new Float64Array(taken.length + 1);
      taken.forEach((other, col) => {
        row[col] = pull(one.at, other.at) + (at === col ? -0.02 : 0);
      });
      row[taken.length] = one.meters;
      return row;
    }),
  );
  const meters = new Float32Array(COLS * ROWS);
  let highest = 0;
  for (let cell = 0; cell < meters.length; cell++) {
    const dry = nth(shore, cell);
    if (dry <= 0) {
      continue;
    }
    const spot = spotOf(cell);
    let high = 0;
    let near = Infinity;
    for (const one of measured) {
      near = Math.min(near, apart(one.at, spot));
    }
    if (near < REACH * 2) {
      taken.forEach((one, at) => {
        high += nth(strong, at) * pull(one.at, spot);
      });
      /* where no height is near it is flat again, without a step */
      const fade = Math.max(0, Math.min(1, (REACH * 2 - near) / REACH));
      high *= fade * fade * (3 - 2 * fade);
    }
    const beach = Math.min(1, dry / 10);
    meters[cell] = Math.max(1, high, 2 * beach) * beach;
    highest = Math.max(highest, nth(meters, cell));
  }
  return { shores, meters, shore, highest, unit: (known.wide * 1000) / WIDTH };
}

const kept = new Map<string, Ground>();
/** The ground of a document, worked out once for the same shores and heights. */
export function groundFor(known: Known): Ground {
  const key = JSON.stringify([known.wide, known.land, known.heights.map(one => [one.at, one.meters])]);
  let ground = kept.get(key);
  if (!ground) {
    ground = groundOf(known);
    kept.set(key, ground);
    if (kept.size > 6) {
      kept.delete(kept.keys().next().value ?? '');
    }
  }
  return ground;
}
/** A value of the ground at any place, between the points it was worked out for. */
export function valueAt(values: Float32Array, [x, y]: Spot): number {
  const [u, v] = [Math.max(0, Math.min(COLS - 1.001, x / STEP)), Math.max(0, Math.min(ROWS - 1.001, y / STEP))];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [a, b, at] = [u - i, v - j, j * COLS + i];
  return (
    (nth(values, at) * (1 - a) + nth(values, at + 1) * a) * (1 - b) +
    (nth(values, at + COLS) * (1 - a) + nth(values, at + COLS + 1) * a) * b
  );
}
export const heightAt = (ground: Ground, spot: Spot): number => valueAt(ground.meters, spot);
export const isDry = (ground: Ground, spot: Spot): boolean => nth(ground.shore, cellOf(spot)) > 0;
