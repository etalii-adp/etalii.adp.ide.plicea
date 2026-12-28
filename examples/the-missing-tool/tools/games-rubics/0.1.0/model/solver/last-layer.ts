/* The last layer: the yellow cross, its edges beside their own colors, the corners in their places, and the corners turned. */
import { nth } from '../../../../../../core/platform/present';
import { type Cube, isSolved, turned } from '../cube';
import { belongs, CORNERS, EDGES, fits, pieceAt, pieceSaid } from '../pieces';
import { capital, timesSaid } from './first-layer';
import { does, hold, set, type Walk, words } from './walk';

const CROSS = "F R U R' U' F'";
const SUNE = "R U R' U R U2 R'";
const NIKLAS = "U R U' L' U R' U' L";
const CORNER = "R' D' R D";
const QUARTERS = [0, 1, 2, -1] as const;
/* the edges and the corners of the upper layer, and the places of the cross at the back, the left, the right and the front */
const EDGES_UP = EDGES.slice(0, 4);
const CORNERS_UP = CORNERS.slice(0, 4);
const RIGHT_FRONT = nth(CORNERS_UP, 0);
const [BACK, LEFT, RIGHT, FRONT] = [1, 3, 5, 7];

const yellow = (cube: Cube, at: number): boolean => cube[at] === 'D';
/** The yellow cross: a dot becomes an L, the L a line, and the line a cross. */
export function yellowCross(walk: Walk): void {
  const crossed = (cube: Cube): number => [BACK, LEFT, RIGHT, FRONT].filter(at => yellow(cube, at)).length;
  while (crossed(walk.cube) < 4) {
    const count = crossed(walk.cube);
    const line = [set(0), set(1)].find(one => {
      const now = turned(walk.cube, one.turns);
      return yellow(now, LEFT) && yellow(now, RIGHT);
    });
    const bend = QUARTERS.map(set).find(one => {
      const now = turned(walk.cube, one.turns);
      return yellow(now, BACK) && yellow(now, LEFT);
    });
    const shape = count === 0 ? 'dot' : line ? 'line' : 'L';
    const seen = {
      dot: 'No yellow edge looks up: there is only a dot.',
      L: 'Two yellow edges beside each other look up: an L. Hold it at the back and the left.',
      line: 'Two yellow edges across from each other look up: a line. Hold it from left to right.',
    }[shape];
    walk.add({
      stage: 3,
      title: { dot: 'From a dot to an L', L: 'From an L to a line', line: 'From a line to the cross' }[shape],
      seen,
      why: 'It is the Righty Alg again, between F and F’. F brings part of the upper layer to the front, the four turns change it there, and F’ puts it back with two edges turned over.',
      parts: [line ?? bend ?? set(0), does('Righty Alg between F and F’', CROSS)],
      pieces: EDGES_UP.map(one => pieceAt(walk.cube, one)),
    });
  }
}

const lined = (cube: Cube): number | undefined =>
  QUARTERS.find(up => {
    const now = turned(cube, set(up).turns);
    return EDGES_UP.every(one => fits(now, one));
  });
/* how the cube is held each time Sune is done, for the fewest times */
function suneWays(cube: Cube): number[] {
  let tried: Array<{ held: number[]; cube: Cube }> = [{ held: [], cube }];
  for (;;) {
    const right = tried.find(one => lined(one.cube) !== undefined);
    if (right) {
      return right.held;
    }
    tried = tried.flatMap(one =>
      QUARTERS.map(about => ({
        held: [...one.held, about],
        cube: turned(one.cube, [...hold(about).turns, ...words(SUNE)]),
      })),
    );
  }
}
/** The yellow edges beside the middles of their own colors. */
export function yellowEdges(walk: Walk): void {
  const ways = suneWays(walk.cube);
  ways.forEach((about, at) => {
    const last = at === ways.length - 1;
    const after = turned(walk.cube, [...hold(about).turns, ...words(SUNE)]);
    walk.add({
      stage: 4,
      title: last ? 'The edges change places' : 'The edges change places, first time',
      seen: last
        ? 'Turn the upper face, and at most two edges beside each other fit. Hold those at the back and the right.'
        : 'Turn the upper face, and only two edges across from each other fit. Then it takes Sune twice.',
      why: 'Sune lets one edge of the cross stay and sends the other three round. The two layers below are open for a moment, and whole again at the end.',
      parts: [hold(about), does('Sune', SUNE), set(last ? (lined(after) ?? 0) : 0)],
      pieces: EDGES_UP.map(one => pieceAt(walk.cube, one)),
    });
  });
  const up = lined(walk.cube) ?? 0;
  if (up) {
    walk.add({
      stage: 4,
      title: 'The cross is turned to its colors',
      seen: 'The four edges are in the right order, but not above their own colors.',
      why: 'They only have to go round together.',
      parts: [set(up)],
      pieces: EDGES_UP.map(one => pieceAt(walk.cube, one)),
    });
  }
}

/** The yellow corners in their places, whichever way round. */
export function yellowCorners(walk: Walk): void {
  const right = (cube: Cube): number => CORNERS_UP.filter(one => belongs(cube, one)).length;
  while (right(walk.cube) < 4) {
    const one = right(walk.cube) > 0;
    const about = one ? (QUARTERS.find(way => belongs(turned(walk.cube, hold(way).turns), RIGHT_FRONT)) ?? 0) : 0;
    const now = turned(walk.cube, hold(about).turns);
    const stays = pieceAt(now, RIGHT_FRONT);
    walk.add({
      stage: 5,
      title: one ? 'Three corners change places' : 'Find a corner that fits',
      seen: one
        ? `The ${pieceSaid(stays)} is in its place. Hold it at the front and the right.`
        : 'No corner is in its place. Do it once from any side, and one will be.',
      why: 'Niklas takes a corner out at the right and one at the left, and puts them back one place further. The corner at the front and the right stays, and so do the edges.',
      parts: [hold(about), does('Niklas', NIKLAS)],
      pieces: CORNERS_UP.map(place => pieceAt(now, place)).filter(piece => !one || piece !== stays),
    });
  }
}

/** The yellow corners turned, each at the front and the right, until yellow looks up. */
export function yellowTurned(walk: Walk): void {
  const upward = (cube: Cube, at: number): boolean => yellow(cube, nth(nth(CORNERS_UP, at), 0));
  while (CORNERS_UP.some((_, at) => !upward(walk.cube, at))) {
    const up = QUARTERS.find(one => !upward(turned(walk.cube, set(one).turns), 0)) ?? 0;
    const now = turned(walk.cube, set(up).turns);
    const piece = pieceAt(now, RIGHT_FRONT);
    const times = [2, 4].find(count => upward(turned(now, Array.from({ length: count }, () => words(CORNER)).flat()), 0)) ?? 2;
    walk.add({
      stage: 6,
      title: capital(pieceSaid(piece)),
      seen: `Yellow looks ${yellow(now, nth(RIGHT_FRONT, 1)) ? 'to the right' : 'to the front'}. That takes the four turns ${timesSaid(times)}.`,
      why: 'The four turns turn this corner in its place and leave the rest of the upper layer alone. The layers below look broken meanwhile. Keep holding the cube the same way and only turn the upper face to the next corner: at the last one everything falls into place.',
      parts: [set(up), does('Corner turn', CORNER, times)],
      pieces: [piece],
    });
  }
  const up = QUARTERS.find(one => isSolved(turned(walk.cube, set(one).turns))) ?? 0;
  if (up) {
    walk.add({
      stage: 6,
      title: 'The last turn',
      seen: 'Everything is right, but the upper face still has to go round.',
      why: 'One turn, and it is done.',
      parts: [set(up)],
      pieces: CORNERS_UP.map(one => pieceAt(walk.cube, one)),
    });
  }
}
