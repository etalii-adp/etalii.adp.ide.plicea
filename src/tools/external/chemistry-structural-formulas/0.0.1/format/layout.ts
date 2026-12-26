/* Where atoms go that have no place yet, as a chemist draws a structure on paper: every bond of one length, the bonds
   of an atom spread evenly where there is room, a chain as a zigzag of 120 degrees, an atom of a triple bond or two
   double bonds in a straight line, and each ring a regular polygon, rings that share a bond fused on it and rings that
   share an atom turned away from each other. Rings of a ring system are laid out together and placed as one piece.
   This is what places the atoms of a SMILES (the agent's and the Toolbox's), the atoms a file gives no place, a new
   bond from an atom (in the direction with the most room, as JME, JChemPaint and ChemDraw sprout one), and what Clean Up
   does to a whole molecule. Nothing here reads a file or draws. */
import { present } from '../../../../../core/platform/present';
import { type Molecule, bondsOf } from './model';

export interface Point {
  x: number;
  y: number;
}
export const TAU = Math.PI * 2;
export const angleOf = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x);
const normalised = (angle: number): number => ((angle % TAU) + TAU) % TAU;
export const along = (from: Point, angle: number, length: number): Point => ({
  x: from.x + Math.cos(angle) * length,
  y: from.y + Math.sin(angle) * length,
});
/* which side of the line from a through b a point is on: positive to its left */
export const sideOf = (a: Point, b: Point, point: Point): number =>
  (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);

/** The angles at which new bonds leave an atom: count of them, around the bonds it has at occupied. One more bond of an
    atom with one goes off at 120 degrees, on the other side of that bond than the atom before it (before), so that a
    chain zigzags, or straight on where the atom is linear (an atom of a triple bond, or of two double bonds). Bonds of
    an atom with none spread evenly, the first downwards to the right as a chain starts; and where it has two or more,
    the new ones go evenly into the widest gap between them. */
export function anglesFor(
  at: Point,
  occupied: readonly Point[],
  count: number,
  options: { linear?: boolean; before?: Point } = {},
): number[] {
  if (count <= 0) {
    return [];
  }
  if (!occupied.length) {
    const start = -Math.PI / 6;
    return Array.from({ length: count }, (_, i) => start + (i * TAU) / count);
  }
  if (occupied.length === 1) {
    const back = angleOf(at, present(occupied[0], 'occupied[0]'));
    if (count === 1) {
      if (options.linear) {
        return [back + Math.PI];
      }
      const one = back + TAU / 3;
      const other = back - TAU / 3;
      if (options.before) {
        /* the side of the bond the atom before the neighbour is on: the new atom goes to the other */
        const before = sideOf(present(occupied[0], 'occupied[0]'), at, options.before);
        const first = sideOf(present(occupied[0], 'occupied[0]'), at, along(at, one, 1));
        return [Math.sign(before) === Math.sign(first) ? other : one];
      }
      /* with nothing to zigzag from, the side that points up or to the right */
      return [Math.sin(one) >= Math.sin(other) ? one : other];
    }
    if (count === 2) {
      return [back + TAU / 3, back - TAU / 3];
    }
    return Array.from({ length: count }, (_, i) => back + ((i + 1) * TAU) / (count + 1));
  }
  const angles = occupied.map(point => normalised(angleOf(at, point))).sort((a, b) => a - b);
  let widest = 0;
  let from = 0;
  for (let i = 0; i < angles.length; i++) {
    const start = present(angles[i], 'angles[i]');
    const end = i + 1 < angles.length ? present(angles[i + 1], 'angles[i + 1]') : present(angles[0], 'angles[0]') + TAU;
    if (end - start > widest) {
      widest = end - start;
      from = start;
    }
  }
  return Array.from({ length: count }, (_, i) => from + (widest * (i + 1)) / (count + 1));
}

/** Whether an atom is linear: it has a triple bond, or two double bonds (as the middle carbon of an allene or of CO2). */
export function isLinear(molecule: Molecule, id: string): boolean {
  const bonds = bondsOf(molecule, id);
  return bonds.some(bond => bond.order === 3) || bonds.filter(bond => bond.order === 2).length >= 2;
}

/** The places of a regular ring of size atoms built on the bond from a to b, on the side side says (positive to the
    left of a to b): a and b first, then the others in their order around it. */
export function ringOnBond(a: Point, b: Point, size: number, side: number): Point[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const apothem = length / (2 * Math.tan(Math.PI / size));
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  const s = side >= 0 ? 1 : -1;
  const centre = { x: middle.x + normal.x * apothem * s, y: middle.y + normal.y * apothem * s };
  const radius = length / (2 * Math.sin(Math.PI / size));
  const start = angleOf(centre, a);
  /* the step that goes from a to b */
  const step = (TAU / size) * (sideOf(centre, a, b) > 0 ? 1 : -1);
  return Array.from({ length: size }, (_, k) => along(centre, start + k * step, radius));
}
