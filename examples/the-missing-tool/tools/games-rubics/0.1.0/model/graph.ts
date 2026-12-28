/* The cube as a graph. Each of its nine layers is a circle, and the three layers along one axis are three circles about
   one middle. Every sticker is in two layers, so it lies where their two circles cross: nine times nine crossings, each
   pair of circles crossing twice, are the 54 stickers. A turn slides the stickers of a layer along its circle, a quarter
   of the way round. It knows no picture, so it can be tested. */
import { nth, present } from '../../../../../core/platform/present';
import { dot, goesTo, PLACES } from './cube';
import type { Axis } from './turns';

export type Spot = readonly [number, number];
export interface Circle {
  /** Which axis its layer turns about: 0 is from left to right, 1 from below to above and 2 from the back to the front. */
  readonly axis: number;
  readonly layer: number;
  readonly middle: Spot;
  readonly radius: number;
  /** The letter of the turn that moves it. */
  readonly letter: string;
}

/* the middles lie as the faces do that are seen when a cube is held with a corner to the front: up above, front at the
   left and right at the right. Two of them are 1 apart, y goes down as on a screen */
const LOW = Math.sqrt(1 / 12);
const MIDDLES: readonly Spot[] = [
  [0.5, LOW],
  [0, -2 * LOW],
  [-0.5, LOW],
];
/* the layer that is seen is the smallest circle; with these three no two stickers come close to each other */
const radiusOf = (layer: number): number => (layer > 0 ? 0.75 : layer < 0 ? 1.23 : 1);
const LETTERS = ['LMR', 'DEU', 'BSF'] as const;
export const CIRCLES: readonly Circle[] = [0, 1, 2].flatMap(axis =>
  [-1, 0, 1].map(layer => ({ axis, layer, middle: nth(MIDDLES, axis), radius: radiusOf(layer), letter: nth([...nth(LETTERS, axis)], layer + 1) })),
);
/** How far the graph reaches from its middle, to every side. */
export const REACH = 2 * LOW + radiusOf(-1);

const TURN = 2 * Math.PI;
const around = (angle: number): number => ((angle % TURN) + TURN) % TURN;
const from = (middle: Spot, spot: Spot): Spot => [spot[0] - middle[0], spot[1] - middle[1]];
export const angleAt = (middle: Spot, spot: Spot): number => Math.atan2(spot[1] - middle[1], spot[0] - middle[0]);
const outOf = (index: number): number => nth(PLACES, index).out.findIndex(one => one !== 0);

/* the two crossings of two circles are the stickers of two faces across from each other: the face that is seen has the
   one nearest to its own middle */
const crossing = (index: number): Spot => {
  const { at, out } = nth(PLACES, index);
  const own = outOf(index);
  const [a, b] = [(own + 1) % 3, (own + 2) % 3];
  const [p, q] = [nth(MIDDLES, a), nth(MIDDLES, b)];
  const [r, s] = [radiusOf(nth(at, a)), radiusOf(nth(at, b))];
  const along = (r * r - s * s + 1) / 2;
  const aside = Math.sqrt(r * r - along * along);
  const way = from(p, q);
  const [one, other] = [1, -1].map((side): Spot => [p[0] + way[0] * along - way[1] * aside * side, p[1] + way[1] * along + way[0] * aside * side]);
  const far = (spot: Spot | undefined): number => Math.hypot(...from(nth(MIDDLES, own), present(spot, 'A crossing')));
  const near = far(one) < far(other);
  return present(near === nth(out, own) > 0 ? one : other, 'A crossing');
};
/** Where each of the 54 stickers lies. */
export const SPOTS: readonly Spot[] = PLACES.map((_, index) => crossing(index));

const QUARTERS = ['x', 'y', 'z'].map(turn => goesTo(turn));
const BACK = ["x'", "y'", "z'"].map(turn => goesTo(turn));
/** The circles a sticker lies on. */
export const circlesAt = (index: number): readonly Circle[] =>
  CIRCLES.filter(({ axis, layer }) => axis !== outOf(index) && nth(nth(PLACES, index).at, axis) === layer);

/* which way round, on the screen, a quarter goes that is clockwise as seen from the outside: the twelve stickers of a
   circle go round it three times together that way, and nine times the other way */
const WAYS = [0, 1, 2].map(axis => {
  const ring = SPOTS.flatMap((_, index) => (circlesAt(index).some(one => one.axis === axis && one.layer === 0) ? [index] : []));
  const sum = ring.reduce((all, index) => all + around(stepped(index, axis, 1)), 0);
  return sum < 4 * TURN ? 1 : -1;
});
/* the angle between a sticker and where a quarter brings it */
function stepped(index: number, axis: number, way: 1 | -1): number {
  const middle = nth(MIDDLES, axis);
  const to = nth(nth(way > 0 ? QUARTERS : BACK, axis), index);
  return angleAt(middle, nth(SPOTS, to)) - angleAt(middle, nth(SPOTS, index));
}
/* how far round its circle a sticker goes with one quarter, forwards or backwards */
const along = (index: number, axis: number, way: 1 | -1): number => {
  const sign = nth(WAYS, axis) * way;
  return sign * around(stepped(index, axis, way) * sign);
};
const rounded = (middle: Spot, spot: Spot, angle: number, grown = 1): Spot => {
  const [x, y] = from(middle, spot);
  const [cos, sin] = [Math.cos(angle) * grown, Math.sin(angle) * grown];
  return [middle[0] + x * cos - y * sin, middle[1] + x * sin + y * cos];
};

/** Where the stickers are that move, by the place each comes from, with these layers so many quarters on their way. */
export function gliding(about: Axis, layers: readonly number[], angle: number): ReadonlyMap<number, Spot> {
  const axis = about.findIndex(one => one !== 0);
  const turned = angle * nth(about, axis);
  const way = turned < 0 ? -1 : 1;
  const whole = Math.floor(Math.abs(turned));
  const share = Math.abs(turned) - whole;
  const to = nth(way > 0 ? QUARTERS : BACK, axis);
  const all = new Map<number, Spot>();
  PLACES.forEach((place, start) => {
    if (!layers.includes(dot(place.at, about))) {
      return;
    }
    const index = Array.from({ length: whole }).reduce<number>(now => nth(to, now), start);
    const spot = nth(SPOTS, index);
    if (outOf(index) !== axis) {
      all.set(start, rounded(nth(MIDDLES, axis), spot, along(index, axis, way) * share));
      return;
    }
    /* the face itself turns about the sticker in its middle, whose nine are not quite a square */
    const heart = nth(SPOTS, index - (index % 9) + 4);
    const next = nth(SPOTS, nth(to, index));
    const [now, then] = [from(heart, spot), from(heart, next)];
    const long = Math.hypot(...now);
    const by = Math.atan2(now[0] * then[1] - now[1] * then[0], now[0] * then[0] + now[1] * then[1]);
    all.set(start, long ? rounded(heart, spot, by * share, 1 + (Math.hypot(...then) / long - 1) * share) : spot);
  });
  return all;
}

/** How many quarters a layer has turned, clockwise about its axis, when it is pulled so far round its circle. A sticker
    that is pulled stays under the pointer, however far apart the places on the circle are. */
export function pulled(circle: Circle, sticker: number | undefined, angle: number): number {
  const { axis } = circle;
  const way = angle * nth(WAYS, axis) < 0 ? -1 : 1;
  if (sticker === undefined) {
    return (way * Math.abs(angle) * 4) / TURN;
  }
  let [left, quarters, index] = [Math.abs(angle), 0, sticker];
  for (;;) {
    const step = Math.abs(along(index, axis, way));
    if (left < step) {
      return way * (quarters + left / step);
    }
    left -= step;
    quarters++;
    index = nth(nth(way > 0 ? QUARTERS : BACK, axis), index);
  }
}
/** Of the two circles a sticker lies on the one that goes the way it is pulled. */
export function circleFor(sticker: number, dx: number, dy: number): Circle {
  const fit = ({ middle }: Circle): number => {
    const [x, y] = from(middle, nth(SPOTS, sticker));
    return Math.abs(dy * x - dx * y) / Math.hypot(x, y);
  };
  return nth([...circlesAt(sticker)].sort((a, b) => fit(b) - fit(a)), 0);
}
