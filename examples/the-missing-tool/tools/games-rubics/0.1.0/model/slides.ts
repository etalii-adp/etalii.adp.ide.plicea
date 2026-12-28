/* How the stickers go over the unfolded cube while a layer turns. The stickers of one face that turn move as one, over
   the flat net to where they come to lie: beside a face that turns they go round with it, along a row they slide, and
   to a face that lies elsewhere in the net they cross over the others. It knows no picture, so it can be tested. */
import { nth } from '../../../../../core/platform/present';
import { dot, PLACES, quarter } from './cube';
import type { Axis } from './turns';

/** Where a sticker lies in the net, in stickers from the middle of the front, how far it is turned and how high it is lifted. */
export interface Lying {
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly lift: number;
}
type Point = readonly [number, number];
interface Path {
  readonly from: Point;
  readonly to: Point;
  /** How far it turns on the way, against the clock. */
  readonly turn: number;
}

/** The middles of the faces U R F D L B: a cross around the front, with the back at the far right. */
export const MIDDLES: readonly Point[] = [
  [0, 3],
  [3, 0],
  [0, 0],
  [0, -3],
  [-3, 0],
  [6, 0],
];
const faceOf = (index: number): number => Math.floor(index / 9);
/** Where the sticker of a place lies in the net. */
export const lies = (index: number): Point => {
  const [x, y] = nth(MIDDLES, faceOf(index));
  const one = index % 9;
  return [x + (one % 3) - 1, y + 1 - Math.floor(one / 3)];
};

const back = (axis: Axis): Axis => [-axis[0] || 0, -axis[1] || 0, -axis[2] || 0];
/* where the sticker of a place comes with a quarter turn of whatever it is in */
const next = (index: number, axis: Axis): number => {
  const place = nth(PLACES, index);
  const [at, out] = [quarter(place.at, axis).join(), quarter(place.out, axis).join()];
  return PLACES.findIndex(one => one.at.join() === at && one.out.join() === out);
};

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const middle = (points: readonly Point[]): Point => [
  points.reduce((sum, one) => sum + one[0], 0) / points.length,
  points.reduce((sum, one) => sum + one[1], 0) / points.length,
];
const rotated = ([x, y]: Point, by: number): Point => [x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by)];

/* how the stickers of one face go: from and to is their middle, and how far they turn is seen from two of them */
function pathOf(moved: ReadonlyArray<readonly [number, number]>): Path {
  const [from, to] = [moved.map(one => lies(one[0])), moved.map(one => lies(one[1]))];
  const [a, b] = [minus(nth(from, 1), nth(from, 0)), minus(nth(to, 1), nth(to, 0))];
  return { from: middle(from), to: middle(to), turn: Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) };
}
/* what goes to a face that is not beside it in the net crosses over others, and is lifted clear of them */
const crosses = ({ from, to, turn }: Path): boolean => Math.abs(turn) > 3 || (Math.abs(turn) < 0.1 && Math.hypot(...minus(to, from)) > 3.5);
const BOW = 1.5;
/* the middle of the net itself, which a wide bow stays away from */
const HEART: Point = [1.5, 0];

/* the middle of what moves, and how far it has turned, after a share of the way */
function along({ from, to, turn }: Path, share: number): readonly [Point, number] {
  const way = minus(to, from);
  const half: Point = [from[0] + way[0] / 2, from[1] + way[1] / 2];
  if (Math.abs(turn) < 0.1) {
    return [[from[0] + way[0] * share, from[1] + way[1] * share], 0];
  }
  if (Math.abs(turn) < 3) {
    /* a quarter: round the one point that stays where it is */
    const side = Math.sign(turn) / 2;
    const still: Point = [half[0] - way[1] * side, half[1] + way[0] * side];
    const [x, y] = rotated(minus(from, still), turn * share);
    return [[still[0] + x, still[1] + y], turn * share];
  }
  /* half a turn: in a bow around the outside, turning the way the bow goes */
  const long = Math.hypot(...way);
  const left: Point = [-way[1] / long, way[0] / long];
  const away = minus(half, HEART);
  const side = left[0] * away[0] + left[1] * away[1] < 0 ? -1 : 1;
  const bow = Math.sin(share * Math.PI) * BOW * side;
  return [[from[0] + way[0] * share + left[0] * bow, from[1] + way[1] * share + left[1] * bow], -side * Math.PI * share];
}
const heightOf = (path: Path): number => {
  if (crosses(path)) {
    /* along a row it goes right over the others, so it comes further forward to be told from them */
    return Math.abs(path.turn) < 0.1 ? 2.4 : 1.1;
  }
  return Math.hypot(...minus(path.to, path.from)) < 0.1 ? 0.1 : 0.22;
};

/** Where the stickers lie that move, by the place each of them comes from, with the layers this far on their way. */
export function sliding(axis: Axis, layers: readonly number[], angle: number): ReadonlyMap<number, Lying> {
  const about = angle < 0 ? back(axis) : axis;
  const whole = Math.floor(Math.abs(angle));
  const share = Math.abs(angle) - whole;
  const starts = PLACES.flatMap((place, index) => (layers.includes(dot(place.at, axis)) ? [index] : []));
  const faces = new Map<number, Array<{ start: number; from: number; to: number }>>();
  for (const start of starts) {
    const from = Array.from({ length: whole }).reduce<number>(now => next(now, about), start);
    faces.set(faceOf(from), [...(faces.get(faceOf(from)) ?? []), { start, from, to: next(from, about) }]);
  }
  const all = new Map<number, Lying>();
  for (const moved of faces.values()) {
    const path = pathOf(moved.map(one => [one.from, one.to]));
    const [now, turn] = along(path, share);
    const lift = heightOf(path) * Math.sin(share * Math.PI);
    for (const { start, from } of moved) {
      const [x, y] = rotated(minus(lies(from), path.from), turn);
      all.set(start, { x: now[0] + x, y: now[1] + y, turn, lift });
    }
  }
  return all;
}
