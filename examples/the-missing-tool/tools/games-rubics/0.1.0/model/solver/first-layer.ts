/* The first layer: the white cross with white up, and then the white corners with white down. */
import { leading, nth } from '../../../../../../core/platform/present';
import { type Cube, goesTo, turned } from '../cube';
import { CORNERS, COLOURS, EDGES, fits, heldWith, pieceAt, pieceSaid, whereIs } from '../pieces';
import { FACES } from '../turns';
import { does, hold, set, type Walk } from './walk';

const MOVES = FACES.flatMap(face => [face, `${face}'`, `${face}2`]);
/* the 24 stickers of edges, by a number of their own, and where each goes with each turn */
const STICKERS = EDGES.flat();
const NUMBER = new Map(STICKERS.map((at, index) => [at, index]));
const numbered = (at: number): number => NUMBER.get(at) ?? 0;
const GOES = MOVES.map(turn => STICKERS.map(at => numbered(nth(goesTo(turn), at))));

/* the fewest turns that bring some white stickers, each of an edge, from where they are to where they belong */
function shortest(from: readonly number[], to: readonly number[]): string[] {
  const code = (places: readonly number[]): number => places.reduce((sum, one) => sum * 24 + one, 0);
  const goal = code(to);
  const cameBy = new Int8Array(24 ** from.length).fill(-1);
  const cameFrom = new Int32Array(24 ** from.length);
  const first = code(from);
  cameBy[first] = 100;
  let layer: Array<readonly number[]> = [from];
  while (cameBy[goal] === -1 && layer.length) {
    const next: Array<readonly number[]> = [];
    for (const places of layer) {
      const at = code(places);
      GOES.forEach((goes, move) => {
        const then = places.map(one => nth(goes, one));
        const reached = code(then);
        if (cameBy[reached] === -1) {
          cameBy[reached] = move;
          cameFrom[reached] = at;
          next.push(then);
        }
      });
    }
    layer = next;
  }
  const made: string[] = [];
  for (let at = goal; at !== first; at = nth(cameFrom, at)) {
    made.unshift(nth(MOVES, nth(cameBy, at)));
  }
  return made;
}

const whiteOf = (cube: Cube, stickers: readonly number[]): number => stickers.find(at => cube[at] === 'U') ?? 0;
const upper = (at: number): boolean => at < 9;
/* where an edge is, as a person sees it */
function edgeSeen(cube: Cube, piece: string): string {
  const stickers = whereIs(cube, piece);
  const white = whiteOf(cube, stickers);
  if (stickers.some(upper)) {
    return upper(white)
      ? 'It is in the upper layer with white up, but above another color.'
      : 'It is in the upper layer, but white looks sideways.';
  }
  return stickers.some(at => at >= 27 && at < 36) ? 'It is in the lower layer.' : 'It is in the middle layer.';
}

/** The white cross: each time the edge that needs the fewest turns, without losing those that are there. */
export function whiteCross(walk: Walk): void {
  const turnsUp = heldWith(walk.cube, 'U') ?? [];
  let holding = turnsUp;
  const homeOf = (cube: Cube, side: string): number => nth([7, 5, 1, 3], [22, 13, 49, 40].findIndex(at => cube[at] === side));
  const sides = ['F', 'R', 'B', 'L'];
  const start = turned(walk.cube, holding);
  const done = sides.filter(side => fits(start, EDGES.find(one => one.includes(homeOf(start, side))) ?? []));
  let left = sides.filter(side => !done.includes(side));
  while (left.length) {
    const cube = turned(walk.cube, holding);
    const place = (side: string): number => numbered(whiteOf(cube, whereIs(cube, pieceName(side))));
    const home = (side: string): number => numbered(homeOf(cube, side));
    const ways = left.map(side => ({
      side,
      turns: shortest([...done, side].map(place), [...done, side].map(home)),
    }));
    const [{ side, turns }] = leading(ways.sort((a, b) => a.turns.length - b.turns.length), 1);
    const piece = pieceName(side);
    const there = done.length;
    done.push(side);
    left = left.filter(one => one !== side);
    /* an edge can come to its place while another one is brought to its own */
    if (!turns.length) {
      continue;
    }
    walk.add({
      stage: 0,
      title: capital(pieceSaid(piece)),
      seen: edgeSeen(cube, piece),
      why: `${there ? `It goes to its place above the ${COLOURS[side]} middle, and the ${there === 1 ? 'edge that is there already comes back to its own' : 'edges that are there already come back to theirs'}.` : `White has to look up, and ${COLOURS[side]} has to meet the ${COLOURS[side]} middle.`} There is no fixed algorithm for the cross: look where the edge is, and where it has to go.`,
      parts: [
        { what: 'hold', turns: holding },
        { what: 'does', turns },
      ],
      pieces: [piece],
    });
    holding = [];
  }
}
const pieceName = (side: string): string => `U${side}`;
export const capital = (text: string): string => text.slice(0, 1).toUpperCase() + text.slice(1);

export const RIGHTY = "R U R' U'";
const RIGHT_FRONT = nth(CORNERS, 4);
const ABOVE = nth(CORNERS, 0);

/* how often the four turns are done until the corner is in its place, or nothing where it never is */
function timesOf(cube: Cube, turns: string, most: number, done: (now: Cube) => boolean): number | undefined {
  let now = cube;
  for (let times = 1; times <= most; times++) {
    now = turned(now, turns.split(' '));
    if (done(now)) {
      return times;
    }
  }
  return undefined;
}

/** The white corners, with white down: a corner above its place goes in with the same four turns, done until it is right. */
export function whiteCorners(walk: Walk): void {
  const down = CORNERS.slice(4);
  let over = heldWith(walk.cube, 'D') ?? [];
  const wrong = (cube: Cube): boolean => down.some(one => !fits(cube, one));
  while (wrong(turned(walk.cube, over))) {
    const cube = turned(walk.cube, over);
    const ways = [0, 1, 2, -1].flatMap(about =>
      [0, 1, 2, -1].flatMap(up => {
        const now = turned(cube, [...hold(about).turns, ...set(up).turns]);
        const piece = pieceAt(now, ABOVE);
        const times = piece.includes('U') && timesOf(now, RIGHTY, 5, then => fits(then, RIGHT_FRONT));
        return times ? [{ about, up, times, piece, white: whiteOf(now, ABOVE) }] : [];
      }),
    );
    const price = (way: (typeof ways)[number]): number => way.times * 4 + Math.abs(way.up) + Math.abs(way.about) / 2;
    const [way] = ways.sort((a, b) => price(a) - price(b));
    const before = { what: 'hold', turns: over } as const;
    over = [];
    if (way) {
      walk.add({
        stage: 1,
        title: capital(pieceSaid(way.piece)),
        seen: `It is in the upper layer, and its white side looks ${way.white < 9 ? 'up' : way.white < 18 ? 'to the right' : 'to the front'}. That takes the Righty Alg ${timesSaid(way.times)}.`,
        why: 'Put the corner above its place. R opens the first layer, U brings the corner over, R’ closes the layer again and U’ goes back. Each time the corner is turned a little further, until white is down.',
        parts: [before, hold(way.about), set(way.up), does('Righty Alg', RIGHTY, way.times)],
        pieces: [way.piece],
      });
    } else {
      const about = [0, 1, 2, -1].find(one => !fits(turned(cube, hold(one).turns), RIGHT_FRONT)) ?? 0;
      const piece = pieceAt(turned(cube, hold(about).turns), RIGHT_FRONT);
      walk.add({
        stage: 1,
        title: `${capital(pieceSaid(piece))}, taken out`,
        seen: 'It is in the first layer already, but in the wrong place or the wrong way round.',
        why: 'The same four turns that put a corner in also take one out. After that it is in the upper layer, where it can be put above its own place.',
        parts: [before, hold(about), does('Righty Alg', RIGHTY)],
        pieces: [piece],
      });
    }
  }
  if (over.length) {
    walk.add({
      stage: 1,
      title: 'Turn the cube over',
      seen: 'The white layer is whole already.',
      why: 'From here on white is down, so that the two layers above it can be seen and reached.',
      parts: [{ what: 'hold', turns: over }],
      pieces: [],
    });
  }
}
export const timesSaid = (times: number): string => nth(['', 'once', 'twice', 'three times', 'four times', 'five times'], times);
