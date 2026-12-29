/* How a tension graph is laid out, as a wheel: a value is a spoke, its low end near the hub and its high end at the
   rim, in the order of the document from the top round with the clock, with its name just outside the rim. A party
   stands outside the names, by the spokes it wishes something of, so that its lines are short, and far enough from the
   next one that both can be read. The wheel is in the middle of its plane, so that it stays where it is while parts are
   added around it. Nothing here draws. */
import { type DeepReadonly, type Point, widthOf } from '../../../../../core/client/portal/tool/kit';
import type { TensionDocument } from '../document';
import { LEAST, MOST } from '../disk/values';
import { within } from '../format/tension';
import { nth } from '../../../../../core/platform/present';

type Graph = DeepReadonly<TensionDocument>;

const TURN = Math.PI * 2;
/* the hub, inside which nothing is set, and the rim of a wheel of a few values */
export const HUB = 44;
const RIM = 190;
/* how many spokes that rim has room for, and how much further out each one more moves it */
const FEW = 9;
const FURTHER = 18;
const HEIGHT = 30;
const MARGIN = 48;
/* how far a name moves out at most to be clear of the others */
const MOST_OUT = 900;

export interface Placed {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Wheel {
  /* the middle of the wheel on its plane, and how large the plane is */
  readonly middle: Point;
  readonly width: number;
  readonly height: number;
  readonly rim: number;
  /* the direction of every value and party, in radians, by their places */
  readonly spokes: readonly number[];
  readonly stands: readonly number[];
  readonly values: readonly Placed[];
  readonly parties: readonly Placed[];
}

/** The direction of a spoke among as many. */
export const spokeAt = (at: number, count: number): number => -Math.PI / 2 + ((at + 0.5) * TURN) / Math.max(1, count);
/** The place among as many spokes that a direction is nearest to. */
export const spokeNear = (direction: number, count: number): number => {
  const turned = (((direction + Math.PI / 2) % TURN) + TURN) % TURN;
  return Math.floor((turned / TURN) * count);
};
/** How far from the middle a setting is. */
export const reach = (at: number, rim: number): number => HUB + ((rim - HUB) * at) / MOST;
/** The setting a distance from the middle stands for. */
export const settingAt = (distance: number, rim: number): number =>
  Math.round(within(((distance - HUB) / (rim - HUB)) * MOST, LEAST, MOST));
export const toward = (direction: number, distance: number): Point => ({
  x: Math.cos(direction) * distance,
  y: Math.sin(direction) * distance,
});

/* how far the middle of a box has to be, in a direction, to clear what ends at a distance */
const clear = (direction: number, distance: number, width: number, height: number): number =>
  distance + (Math.abs(Math.cos(direction)) * width) / 2 + (Math.abs(Math.sin(direction)) * height) / 2;
/* the way from one direction to another, the short way round */
const turnTo = (from: number, to: number): number => {
  const by = to - from;
  return by - TURN * Math.round(by / TURN);
};

/* The directions the parties stand in: towards the middle of the spokes each wishes something of, and pushed apart
   until every two have room. */
function standsOf(doc: Graph, spokes: readonly number[]): number[] {
  const spokeOf = new Map(doc.values.map((value, at) => [value.id, nth(spokes, at)]));
  const stands = doc.parties.map((party, at) => {
    let [x, y] = [0, 0];
    for (const wish of doc.wishes) {
      const spoke = wish.party === party.id ? spokeOf.get(wish.value) : undefined;
      if (spoke !== undefined) {
        x += Math.cos(spoke);
        y += Math.sin(spoke);
      }
    }
    return { at, to: Math.hypot(x, y) > 0.01 ? Math.atan2(y, x) : Math.PI / 2 + at * 0.4 };
  });
  const gap = Math.min(0.56, (TURN / Math.max(1, stands.length)) * 0.95);
  for (let round = 0; round < 200 && stands.length > 1; round++) {
    stands.sort((a, b) => turnTo(0, a.to) - turnTo(0, b.to));
    for (let i = 0; i < stands.length; i++) {
      const [one, next] = [nth(stands, i), nth(stands, (i + 1) % stands.length)];
      const between = (((next.to - one.to) % TURN) + TURN) % TURN;
      if (between < gap) {
        one.to -= (gap - between) / 2;
        next.to += (gap - between) / 2;
      }
    }
  }
  return stands.sort((a, b) => a.at - b.at).map(one => one.to);
}

/* whether two boxes lie over each other, or nearly */
const BETWEEN = 6;
const meet = (a: Placed, b: Placed): boolean =>
  a.x < b.x + b.width + BETWEEN &&
  b.x < a.x + a.width + BETWEEN &&
  a.y < b.y + b.height + BETWEEN &&
  b.y < a.y + a.height + BETWEEN;
/* a box in a direction, as near the middle as it can stand from a distance on without lying over another */
function around(direction: number, width: number, from: number, others: readonly Placed[]): Placed {
  for (let out = from; ; out += FURTHER / 2) {
    const middle = toward(direction, clear(direction, out, width, HEIGHT));
    const box = { x: middle.x - width / 2, y: middle.y - HEIGHT / 2, width, height: HEIGHT };
    if (out > from + MOST_OUT || !others.some(other => meet(box, other))) {
      return box;
    }
  }
}

/** The wheel of a graph. */
export function laidOut(doc: Graph): Wheel {
  const rim = RIM + Math.max(0, doc.values.length - FEW) * FURTHER;
  const spokes = doc.values.map((_, at) => spokeAt(at, doc.values.length));
  const stands = standsOf(doc, spokes);
  const wide = Math.max(60, ...doc.values.map(value => widthOf(value.name, 6.8, 32, 190)));
  const boxes: Placed[] = [];
  const values = doc.values.map((value, at) => {
    const box = around(nth(spokes, at), widthOf(value.name, 6.8, 32, 190), rim + 13, boxes);
    boxes.push(box);
    return box;
  });
  const parties = doc.parties.map((party, at) => {
    const direction = nth(stands, at);
    /* past the name of a value in that direction, and further at the top and the bottom, where boxes are widest */
    const from = clear(direction, rim + 13, wide * 2, HEIGHT * 2) + 20 + 34 * Math.abs(Math.sin(direction));
    const box = around(direction, widthOf(party.name, 6.8, 62, 230), from, boxes);
    boxes.push(box);
    return box;
  });
  const across = Math.max(rim, ...boxes.map(box => Math.max(-box.x, box.x + box.width))) + MARGIN;
  const down = Math.max(rim, ...boxes.map(box => Math.max(-box.y, box.y + box.height))) + MARGIN;
  const onPlane = (box: Placed): Placed => ({ ...box, x: box.x + across, y: box.y + down });
  return {
    middle: { x: across, y: down },
    width: across * 2,
    height: down * 2,
    rim,
    spokes,
    stands,
    values: values.map(onPlane),
    parties: parties.map(onPlane),
  };
}

export const middleOf = (box: Placed): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const fixed = (point: Point): string => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
/** A straight line between two points. */
export const across = (from: Point, to: Point): string => `M${fixed(from)}L${fixed(to)}`;

/** The outline of how the values are set: a closed, slightly rounded line through one point on every spoke, around the
    middle; nothing for fewer than three. */
export function outline(points: readonly Point[]): string {
  const count = points.length;
  if (count < 3) {
    return '';
  }
  const at = (place: number): Point => nth(points, (place + count) % count);
  let line = `M${fixed(at(0))}`;
  for (let i = 0; i < count; i++) {
    const [before, from, to, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const bend = 0.13;
    const first = { x: from.x + (to.x - before.x) * bend, y: from.y + (to.y - before.y) * bend };
    const second = { x: to.x - (after.x - from.x) * bend, y: to.y - (after.y - from.y) * bend };
    line += `C${fixed(first)} ${fixed(second)} ${fixed(to)}`;
  }
  return `${line}Z`;
}

/** A spring along a spoke, from where a value is to where the wish of a party lets it be, beside the spoke. */
export function spring(from: number, to: number, beside: number): string {
  const turns = 7;
  const step = (to - from) / turns;
  let line = `M${from.toFixed(1)} 0L${(from + step / 2).toFixed(1)} ${beside}`;
  for (let i = 1; i < turns; i++) {
    line += `L${(from + step * i).toFixed(1)} ${beside + (i % 2 ? 3.5 : -3.5)}`;
  }
  return `${line}L${to.toFixed(1)} ${beside}`;
}

/** How far beside its spoke the wish at a place among those of one value is drawn, to one side and the other in turn. */
export const besideOf = (at: number): number => (at % 2 ? -1 : 1) * (10 + Math.floor(at / 2) * 9);

/** The curve of an influence between the rims of two spokes, bent through the wheel, and where its sign stands. */
export function influenceLine(wheel: Wheel, from: number, to: number): { d: string; sign: Point } {
  const [one, other] = [toward(from, wheel.rim + 2), toward(to, wheel.rim + 3)];
  const [dx, dy] = [other.x - one.x, other.y - one.y];
  const length = Math.hypot(dx, dy) || 1;
  const mid = { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 };
  /* further aside the nearer it comes to the hub, so that it passes beside it */
  const aside = 22 + Math.max(0, 1 - Math.hypot(mid.x, mid.y) / (HUB * 2.5)) * HUB * 2.6;
  const bend = {
    x: mid.x * 0.35 - (dy / length) * aside,
    y: mid.y * 0.35 + (dx / length) * aside,
  };
  /* a fifth of the way along the curve */
  const [near, half, far] = [0.64, 0.32, 0.04];
  return {
    d: `M${fixed(one)}Q${fixed(bend)} ${fixed(other)}`,
    sign: {
      x: near * one.x + half * bend.x + far * other.x - (dy / length) * 11,
      y: near * one.y + half * bend.y + far * other.y + (dx / length) * 11,
    },
  };
}
