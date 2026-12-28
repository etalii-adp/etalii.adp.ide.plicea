/* A cube as its 54 stickers, face by face in the order U R F D L B and each face from its top left to its bottom right.
   A sticker is the letter of the face it belongs to on a solved cube that is held with white up and green in front. */
import { nth } from '../../../../../core/platform/present';
import type { Net } from '../document';
import { type Axis, FACES, turning } from './turns';

export type Cube = readonly string[];
export interface Place {
  /** Where the piece is that has the sticker, each part -1, 0 or 1. */
  readonly at: Axis;
  /** Which way the sticker faces. */
  readonly out: Axis;
}

const placeOn = (face: string, a: number, b: number): Place => {
  switch (face) {
    case 'U':
      return { at: [a, 1, -b], out: [0, 1, 0] };
    case 'D':
      return { at: [a, -1, b], out: [0, -1, 0] };
    case 'F':
      return { at: [a, b, 1], out: [0, 0, 1] };
    case 'B':
      return { at: [-a, b, -1], out: [0, 0, -1] };
    case 'R':
      return { at: [1, b, -a], out: [1, 0, 0] };
    default:
      return { at: [-1, b, a], out: [-1, 0, 0] };
  }
};
/** Where each of the 54 stickers is. */
export const PLACES: readonly Place[] = FACES.flatMap(face =>
  [1, 0, -1].flatMap(b => [-1, 0, 1].map(a => placeOn(face, a, b))),
);
const keyOf = ({ at, out }: Place): string => `${at.join()}|${out.join()}`;
const INDEX = new Map(PLACES.map((one, index) => [keyOf(one), index]));
export const dot = (a: Axis, b: Axis): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A point after a quarter turn about an axis, clockwise as seen from the outside. */
export const quarter = (v: Axis, k: Axis): Axis => {
  const d = dot(k, v);
  const cross = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  const part = (i: 0 | 1 | 2): number => k[i] * d - nth(cross, i) || 0;
  return [part(0), part(1), part(2)];
};
export const turns = (place: Axis, turn: string): boolean => {
  const { axis, layers } = turning(turn);
  return layers.includes(dot(place, axis));
};

const known = new Map<string, readonly number[]>();
/** Where the sticker of each place goes with a turn. */
export function goesTo(turn: string): readonly number[] {
  const had = known.get(turn);
  if (had) {
    return had;
  }
  const { axis, quarters } = turning(turn);
  const to = PLACES.map((place, index) => {
    if (!turns(place.at, turn)) {
      return index;
    }
    let { at, out } = place;
    for (let made = 0; made < (quarters + 4) % 4; made++) {
      at = quarter(at, axis);
      out = quarter(out, axis);
    }
    return INDEX.get(keyOf({ at, out })) ?? index;
  });
  known.set(turn, to);
  return to;
}
export function turned(cube: Cube, made: readonly string[]): Cube {
  return made.reduce<Cube>((now, turn) => {
    const next = [...now];
    goesTo(turn).forEach((to, from) => {
      next[to] = nth(now, from);
    });
    return next;
  }, cube);
}

export const SOLVED: Cube = FACES.flatMap(face => Array.from({ length: 9 }, () => face as string));
export const isSolved = (cube: Cube): boolean => cube.every((one, index) => one === cube[index - (index % 9)]);

const NAMES = ['up', 'right', 'front', 'down', 'left', 'back'] as const;
export const netOf = (cube: Cube): Net => {
  const face = (at: number): string => {
    const letters = cube.slice(at * 9, at * 9 + 9).join('');
    return `${letters.slice(0, 3)} ${letters.slice(3, 6)} ${letters.slice(6)}`;
  };
  return { up: face(0), right: face(1), front: face(2), down: face(3), left: face(4), back: face(5) };
};
export const lettersOf = (face: string): string[] => [...face.toUpperCase().replace(/\s/g, '')];
/** The stickers of a net, or nothing where a face has no nine of them or one has a letter that is no color. */
export function cubeOf(net: Net): Cube | undefined {
  const faces = NAMES.map(name => lettersOf(net[name]));
  const right = faces.every(face => face.length === 9 && face.every(one => FACES.includes(one as 'U')));
  return right ? faces.flat() : undefined;
}
export const FACE_NAMES = NAMES;
