/* The middle layer: the four edges without yellow, each put in from the upper layer. */
import { leading, nth } from '../../../../../../core/platform/present';
import { type Cube, turned } from '../cube';
import { COLOURS, EDGES, fits, pieceAt, pieceSaid } from '../pieces';
import { capital } from './first-layer';
import { does, hold, set, type Walk } from './walk';

const TO_RIGHT = "U R U' R' U' F' U F";
const TO_LEFT = "U' L' U L U F U' F'";
const ABOVE_FRONT = nth(EDGES, 1);
const RIGHT = nth(EDGES, 8);
const QUARTERS = [0, 1, 2, -1] as const;

/* the edges above that can go in now, each with how the cube is held for it */
const waysIn = (cube: Cube): Array<{ about: number; up: number; piece: string; right: boolean; front: string }> =>
  QUARTERS.flatMap(about =>
    QUARTERS.flatMap(up => {
      const now = turned(cube, [...hold(about).turns, ...set(up).turns]);
      const piece = pieceAt(now, ABOVE_FRONT);
      const front = nth(now, 22);
      const [upward, forward] = leading(ABOVE_FRONT, 2);
      return !piece.includes('D') && now[forward] === front
        ? [{ about, up, piece, right: now[upward] === now[13], front }]
        : [];
    }),
  );
/** Each edge of the middle layer: put above the middle of its own color, it goes in to the right or to the left. */
export function middleEdges(walk: Walk): void {
  while (EDGES.slice(8).some(one => !fits(walk.cube, one))) {
    const ways = waysIn(walk.cube).sort((a, b) => Math.abs(a.up) + Math.abs(a.about) - Math.abs(b.up) - Math.abs(b.about));
    const [way] = ways;
    if (way) {
      const { about, up, piece, right, front } = way;
      walk.add({
        stage: 2,
        title: capital(pieceSaid(piece)),
        seen: `It is above the ${COLOURS[front]} middle, and has to go down to the ${right ? 'right' : 'left'}.`,
        why: `First the edge moves away from its place. Then the corner below its place comes up to meet it, and the two go back in together. The first layer is open for a moment, and whole again at the end.`,
        parts: [hold(about), set(up), does(right ? 'Edge to the right' : 'Edge to the left', right ? TO_RIGHT : TO_LEFT)],
        pieces: [piece],
      });
    } else {
      const about = QUARTERS.find(one => !fits(turned(walk.cube, hold(one).turns), RIGHT)) ?? 0;
      const piece = pieceAt(turned(walk.cube, hold(about).turns), RIGHT);
      walk.add({
        stage: 2,
        title: `${capital(pieceSaid(piece))}, taken out`,
        seen: 'It is in the middle layer already, but in the wrong place or the wrong way round, and no other edge can go in.',
        why: 'Another edge is put in its place, which brings this one to the upper layer.',
        parts: [hold(about), does('Edge to the right', TO_RIGHT)],
        pieces: [piece],
      });
    }
  }
}
