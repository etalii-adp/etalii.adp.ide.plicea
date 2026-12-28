/* The turns of a cube in the notation people learn them in: U is a quarter turn of the upper face, clockwise as you look
   at that face, U' the same turn backwards and U2 a half turn. M, E and S turn a layer in the middle, and x, y and z the
   whole cube, as R, U and F do. */
import { nth, present } from '../../../../../core/platform/present';
export type Axis = readonly [number, number, number];
export interface Turning {
  /** What it turns about, seen from the outside. */
  readonly axis: Axis;
  /** The layers along that axis that turn: 1 is the face itself, 0 the middle and -1 the other side. */
  readonly layers: readonly number[];
  /** Quarters, clockwise as seen from the outside: 1, 2 or -1. */
  readonly quarters: number;
}

const ALL = [-1, 0, 1] as const;
const LETTERS: Readonly<Record<string, readonly [Axis, readonly number[]]>> = {
  U: [[0, 1, 0], [1]],
  D: [[0, -1, 0], [1]],
  R: [[1, 0, 0], [1]],
  L: [[-1, 0, 0], [1]],
  F: [[0, 0, 1], [1]],
  B: [[0, 0, -1], [1]],
  M: [[-1, 0, 0], [0]],
  E: [[0, -1, 0], [0]],
  S: [[0, 0, 1], [0]],
  x: [[1, 0, 0], ALL],
  y: [[0, 1, 0], ALL],
  z: [[0, 0, 1], ALL],
};
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
const ONE = /^([UDRLFBMESxyz])(2'?|'2?)?$/;
export const isTurn = (word: string): boolean => ONE.test(word);
/** The letter of a turn, without how far it goes. */
export const letterOf = (turn: string): string => turn.slice(0, 1);

/** The turns of a text, each as a word; what is no turn is left out. */
export const turnsOf = (text: string): string[] =>
  text
    .replaceAll('’', "'")
    .split(/\s+/)
    .filter(isTurn)
    .map(one => (one.includes('2') ? letterOf(one) + '2' : one));
/** The words of a text that are no turns. */
export const strangersOf = (text: string): string[] =>
  text
    .replaceAll('’', "'")
    .split(/\s+/)
    .filter(word => word && !isTurn(word));
export const written = (turns: readonly string[]): string => turns.join(' ');

const quartersOf = (turn: string): number => (turn.endsWith('2') ? 2 : turn.endsWith("'") ? -1 : 1);
export const turning = (turn: string): Turning => {
  const [axis, layers] = present(LETTERS[letterOf(turn)], `The turn ${turn}`);
  return { axis, layers, quarters: quartersOf(turn) };
};
/** A turn by its letter and its quarters, clockwise; nothing where it comes back to where it was. */
export const turnBy = (letter: string, quarters: number): string | undefined =>
  [undefined, letter, `${letter}2`, `${letter}'`][((quarters % 4) + 4) % 4];
export const backwards = (turn: string): string => turnBy(letterOf(turn), -quartersOf(turn)) ?? turn;
/** Whether the whole cube turns, which moves no piece from its place among the others. */
export const isWhole = (turn: string): boolean => /^[xyz]/.test(turn);
/** The letter of the turn that moves these layers about this axis, and whether it goes the other way round it. */
export function letterFor(axis: Axis, layer: number): { letter: string; sign: 1 | -1 } {
  for (const [letter, [about, layers]] of Object.entries(LETTERS)) {
    const same = about[0] * axis[0] + about[1] * axis[1] + about[2] * axis[2];
    if (same && layers.length === 1 && nth(layers, 0) * same === layer) {
      return { letter, sign: same > 0 ? 1 : -1 };
    }
  }
  return { letter: 'U', sign: 1 };
}

const SAID: Readonly<Record<string, string>> = {
  U: 'upper face',
  D: 'lower face',
  R: 'right face',
  L: 'left face',
  F: 'front face',
  B: 'back face',
  M: 'middle layer, as the left face turns',
  E: 'middle layer, as the lower face turns',
  S: 'middle layer, as the front face turns',
  x: 'whole cube, as the right face turns',
  y: 'whole cube, as the upper face turns',
  z: 'whole cube, as the front face turns',
};
/** A turn in words. */
export const turnSaid = (turn: string): string =>
  `${present(SAID[letterOf(turn)], turn)}, ${turn.endsWith('2') ? 'half a turn' : turn.endsWith("'") ? 'a quarter backwards' : 'a quarter'}`;

/** Turns that mix a cube well: none undoes the one before it. */
export function scrambleOf(count = 20, random: () => number = Math.random): string[] {
  const made: string[] = [];
  const axis = (letter: string): number => FACES.indexOf(letter as (typeof FACES)[number]) % 3;
  while (made.length < count) {
    const letter = nth(FACES, Math.floor(random() * 6));
    const before = made.at(-1)?.[0];
    const earlier = made.at(-2)?.[0];
    const again = before && (before === letter || (earlier && axis(before) === axis(letter) && axis(earlier) === axis(letter)));
    if (!again) {
      made.push(letter + nth(['', "'", '2'], Math.floor(random() * 3)));
    }
  }
  return made;
}
