/* The pieces of a cube: which stickers are of one piece, what a piece is called, and whether a cube can be real. */
import { leading, nth } from '../../../../../core/platform/present';
import { type Cube, turned } from './cube';

/* the stickers of the places an edge and a corner can be in; those of a corner go round it clockwise */
export const EDGES: ReadonlyArray<readonly number[]> = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
export const CORNERS: ReadonlyArray<readonly number[]> = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
export const COLOURS: Readonly<Record<string, string>> = {
  U: 'white',
  R: 'red',
  F: 'green',
  D: 'yellow',
  L: 'orange',
  B: 'blue',
};
const ORDER = 'UDFBRL';
const sorted = (letters: readonly string[]): string =>
  [...letters].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
/** What a piece is known by, wherever it is: the letters of its colors in a fixed order. */
export const pieceAt = (cube: Cube, stickers: readonly number[]): string => sorted(stickers.map(at => nth(cube, at)));
export const pieceSaid = (piece: string): string => {
  const words = [...piece].map(one => COLOURS[one]);
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1) ?? ''} ${piece.length === 2 ? 'edge' : 'corner'}`;
};
const PIECES = [...EDGES, ...CORNERS];
/** The stickers of the place a piece is in. */
export const whereIs = (cube: Cube, piece: string): readonly number[] =>
  PIECES.find(one => one.length === piece.length && pieceAt(cube, one) === piece) ?? [];
/** Whether the piece in a place belongs there: each of its stickers has the color of the middle of its face. */
export const fits = (cube: Cube, stickers: readonly number[]): boolean =>
  stickers.every(at => cube[at] === cube[at - (at % 9) + 4]);
/** Whether the piece belongs in the place, whichever way round it is in it. */
export const belongs = (cube: Cube, stickers: readonly number[]): boolean =>
  pieceAt(cube, stickers) === sorted(stickers.map(at => nth(cube, at - (at % 9) + 4)));

const HOLDS = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap(first => ['', 'y', 'y2', "y'"].map(then => [first, then].filter(Boolean)));
/** The turns of the whole cube that bring a color up, and another in front where one is said. */
export const heldWith = (cube: Cube, up: string, front?: string): readonly string[] | undefined =>
  HOLDS.filter(ways => {
    const now = turned(cube, ways);
    return now[4] === up && (front === undefined || now[22] === front);
  }).sort((a, b) => a.length - b.length)[0];

const isEven = (order: readonly number[]): boolean => {
  let swaps = 0;
  order.forEach((one, at) => {
    swaps += order.slice(at + 1).filter(later => later < one).length;
  });
  return swaps % 2 === 0;
};
/* how far a piece is turned in its place: which of its stickers is the first one of the piece as it is on a solved cube */
const round = (cube: Cube, at: readonly number[], own: string): number => at.findIndex(one => cube[one] === own);

/** What keeps a cube from being a real one, in a sentence, or nothing. */
export function faultOf(cube: Cube): string | undefined {
  for (const [letter, colour] of Object.entries(COLOURS)) {
    const count = cube.filter(one => one === letter).length;
    if (count !== 9) {
      return `There are ${count} ${colour} stickers, and a cube has nine of each color.`;
    }
  }
  const hold = heldWith(cube, 'U', 'F');
  const held = hold && turned(cube, hold);
  if (!held || held[13] !== 'R') {
    return 'The middles of the faces are not where they are on a real cube.';
  }
  const home = [...'URFDLB'].flatMap(one => Array.from({ length: 9 }, () => one));
  const orders = [EDGES, CORNERS].map(places => {
    const names = places.map(one => pieceAt(home, one));
    return places.map(one => names.indexOf(pieceAt(held, one)));
  });
  for (const [kind, order] of orders.entries()) {
    const twice = order.find((one, at) => one < 0 || order.indexOf(one) !== at);
    if (twice !== undefined) {
      return `One ${kind ? 'corner' : 'edge'} has colors that no piece of a real cube has, or is there twice.`;
    }
  }
  const [edges, corners] = leading(orders, 2);
  /* the letter that the first sticker of a piece has on a solved cube */
  const own = (places: ReadonlyArray<readonly number[]>, piece: number): string => nth(home, nth(nth(places, piece), 0));
  const flips = edges.reduce((sum, one, at) => sum + round(held, nth(EDGES, at), own(EDGES, one)), 0);
  if (flips % 2) {
    return 'One edge is the wrong way round: no turns of a real cube lead to this.';
  }
  const twists = corners.reduce((sum, one, at) => sum + round(held, nth(CORNERS, at), own(CORNERS, one)), 0);
  if (twists % 3) {
    return 'One corner is turned in its place: no turns of a real cube lead to this.';
  }
  if (isEven(edges) !== isEven(corners)) {
    return 'Two pieces are in each other’s place: no turns of a real cube lead to this.';
  }
  return undefined;
}
