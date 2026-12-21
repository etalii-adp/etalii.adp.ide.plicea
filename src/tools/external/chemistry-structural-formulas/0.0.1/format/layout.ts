/* Where atoms go that have no place yet, as a chemist draws a structure on paper: every bond of one length, the bonds
   of an atom spread evenly where there is room, a chain as a zigzag of 120 degrees, an atom of a triple bond or two
   double bonds in a straight line, and each ring a regular polygon, rings that share a bond fused on it and rings that
   share an atom turned away from each other. Rings of a ring system are laid out together and placed as one piece.
   This is what places the atoms of a SMILES (the agent's and the Toolbox's), the atoms a file gives no place, a new
   bond from an atom (in the direction with the most room, as JME, JChemPaint and ChemDraw sprout one), and what Clean Up
   does to a whole molecule. Nothing here reads a file or draws. */
import { neighboursOf, ringsOf } from './chemistry';
import { bondsOf, type Atom, type Molecule } from './model';
import { present } from '../../../../../core/platform/present';

export interface Point {
  x: number;
  y: number;
}
const TAU = Math.PI * 2;
const angleOf = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x);
const normalised = (angle: number): number => ((angle % TAU) + TAU) % TAU;
const along = (from: Point, angle: number, length: number): Point => ({
  x: from.x + Math.cos(angle) * length,
  y: from.y + Math.sin(angle) * length,
});
/* which side of the line from a through b a point is on: positive to its left */
const sideOf = (a: Point, b: Point, point: Point): number =>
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
/** The places of a regular ring of size atoms that has one atom at a point and lies in a direction from it. */
export function ringFromAtom(at: Point, direction: number, size: number, length: number): Point[] {
  const radius = length / (2 * Math.sin(Math.PI / size));
  const centre = along(at, direction, radius);
  const start = angleOf(centre, at);
  return Array.from({ length: size }, (_, k) => along(centre, start + (k * TAU) / size, radius));
}
/** The places of a regular ring of size atoms around a centre, its lowest bond level, as a ring is drawn alone. */
export function ringAround(centre: Point, size: number, length: number): Point[] {
  const radius = length / (2 * Math.sin(Math.PI / size));
  /* the first atom at the bottom left, so that the bond at the bottom is level */
  const start = -Math.PI / 2 - Math.PI / size;
  return Array.from({ length: size }, (_, k) => along(centre, start + (k * TAU) / size, radius));
}

/* the ring systems of a molecule: rings that share an atom belong together */
function ringSystemsOf(rings: readonly string[][]): string[][][] {
  const systems: Array<{ atoms: Set<string>; rings: string[][] }> = [];
  for (const ring of rings) {
    const touching = systems.filter(system => ring.some(id => system.atoms.has(id)));
    const merged = { atoms: new Set(ring), rings: [ring] };
    for (const system of touching) {
      for (const id of system.atoms) {
        merged.atoms.add(id);
      }
      merged.rings.push(...system.rings);
      systems.splice(systems.indexOf(system), 1);
    }
    systems.push(merged);
  }
  return systems.map(system => system.rings);
}

/* the places of the atoms of a ring system, laid out by itself around nothing in particular: the first ring as a
   regular polygon, and each ring that shares a bond or an atom with what is laid out added to it */
function systemLayout(rings: readonly string[][], length: number): Map<string, Point> {
  const placed = new Map<string, Point>();
  const ordered = [...rings].sort((a, b) => (b.length === 6 ? 1 : 0) - (a.length === 6 ? 1 : 0));
  const first = present(ordered[0], 'ordered[0]');
  ringAround({ x: 0, y: 0 }, first.length, length).forEach((point, at) =>
    placed.set(present(first[at], 'first[at]'), point),
  );
  const left = new Set(ordered.slice(1));
  while (left.size) {
    /* the ring that shares the most with what is laid out */
    let best: string[] | undefined;
    let shared = 0;
    for (const ring of left) {
      const count = ring.filter(id => placed.has(id)).length;
      if (count > shared) {
        shared = count;
        best = ring;
      }
    }
    if (!best) {
      /* a ring that shares nothing goes beside the rest */
      best = present(left.values().next().value, 'left.values().next().value');
      const right = Math.max(...[...placed.values()].map(point => point.x)) + length * 2;
      ringAround({ x: right, y: 0 }, best.length, length).forEach((point, at) =>
        placed.set(present(present(best, 'best')[at], "present(best, 'best')[at]"), point),
      );
      left.delete(best);
      continue;
    }
    left.delete(best);
    const size = best.length;
    const centroid = centroidOf([...placed.values()]);
    /* two atoms of it next to each other that are laid out: it is fused on their bond */
    let pair = -1;
    for (let i = 0; i < size; i++) {
      if (
        placed.has(present(best[i], 'best[i]')) &&
        placed.has(present(best[(i + 1) % size], 'best[(i + 1) % size]'))
      ) {
        pair = i;
      }
    }
    if (pair >= 0) {
      const ring = [...best.slice(pair), ...best.slice(0, pair)];
      const a = present(placed.get(present(ring[0], 'ring[0]')), "placed.get(present(ring[0], 'ring[0]'))");
      const b = present(placed.get(present(ring[1], 'ring[1]')), "placed.get(present(ring[1], 'ring[1]'))");
      /* on the side of the bond away from the rest */
      const side =
        -Math.sign(
          sideOf(
            a,
            b,
            nearestCentreOf(rings, present(ring[0], 'ring[0]'), present(ring[1], 'ring[1]'), placed) ?? centroid,
          ),
        ) || 1;
      const points = ringOnBond(a, b, size, side);
      ring.forEach((id, at) => {
        if (!placed.has(id)) {
          placed.set(id, present(points[at], 'points[at]'));
        }
      });
      continue;
    }
    /* one atom in common: a spiro ring, turned away from the rest */
    const common = best.findIndex(id => placed.has(id));
    const ring = [...best.slice(common), ...best.slice(0, common)];
    const at = present(placed.get(present(ring[0], 'ring[0]')), "placed.get(present(ring[0], 'ring[0]'))");
    const points = ringFromAtom(at, angleOf(centroid, at), size, length);
    ring.forEach((id, index) => {
      if (!placed.has(id)) {
        placed.set(id, present(points[index], 'points[index]'));
      }
    });
  }
  return placed;
}
/* the centre of the ring laid out already that holds both atoms of a bond, where one does */
function nearestCentreOf(
  rings: readonly string[][],
  a: string,
  b: string,
  placed: Map<string, Point>,
): Point | undefined {
  const ring = rings.find(one => one.includes(a) && one.includes(b) && one.every(id => placed.has(id)));
  return ring ? centroidOf(ring.map(id => present(placed.get(id), 'placed.get(id)'))) : undefined;
}
export const centroidOf = (points: readonly Point[]): Point =>
  points.length
    ? {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      }
    : { x: 0, y: 0 };

/** Places every atom of a molecule that is marked unplaced, and leaves the others where they are: from the atoms that
    have a place outwards, bond by bond, a ring system that has no place yet as one piece; a fragment of which nothing
    has a place starts at start, or to the right of what there is. The atoms keep their mark, which says that their
    file gives them no place, until they are written (settle). */
export function placeMissing(molecule: Molecule, length: number, start?: Point): void {
  const missing = molecule.atoms.filter(atom => atom.unplaced);
  if (!missing.length) {
    return;
  }
  const byId = new Map(molecule.atoms.map(atom => [atom.id, atom]));
  const placed = new Set(molecule.atoms.filter(atom => !atom.unplaced).map(atom => atom.id));
  const neighbours = neighboursOf(molecule);
  const rings = ringsOf(molecule);
  const systems = ringSystemsOf(rings);
  const systemOf = new Map<string, string[][]>();
  for (const system of systems) {
    for (const ring of system) {
      for (const id of ring) {
        systemOf.set(id, system);
      }
    }
  }
  const put = (id: string, point: Point): void => {
    const atom = present(byId.get(id), 'byId.get(id)');
    atom.x = point.x;
    atom.y = point.y;
    placed.add(id);
  };
  /* a ring system with no atom placed goes in as one piece, its atom id at a point and lying in a direction from it */
  const placeSystem = (id: string, at: Point, direction: number | undefined): string[] => {
    const system = present(systemOf.get(id), 'systemOf.get(id)');
    const local = systemLayout(system, length);
    const atLocal = present(local.get(id), 'local.get(id)');
    const centre = centroidOf([...local.values()]);
    const turn = direction === undefined ? 0 : direction - angleOf(atLocal, centre);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const ids = [...local.keys()];
    for (const one of ids) {
      if (placed.has(one)) {
        continue;
      }
      const point = present(local.get(one), 'local.get(one)');
      const dx = point.x - atLocal.x;
      const dy = point.y - atLocal.y;
      put(one, { x: at.x + dx * cos - dy * sin, y: at.y + dx * sin + dy * cos });
    }
    return ids;
  };
  const wholeSystemMissing = (id: string): boolean => {
    const system = systemOf.get(id);
    return !!system && system.every(ring => ring.every(one => !placed.has(one)));
  };
  /* the right edge of what is placed, where a fragment of nothing placed starts */
  const startOf = (): Point => {
    if (start) {
      return start;
    }
    const xs = molecule.atoms.filter(atom => placed.has(atom.id)).map(atom => atom.x);
    return xs.length ? { x: Math.max(...xs) + length * 2.5, y: 0 } : { x: 0, y: 0 };
  };
  const pointOf = (id: string): Point => present(byId.get(id), 'byId.get(id)');
  for (const first of missing) {
    if (placed.has(first.id)) {
      continue;
    }
    /* the fragment of this atom: it grows from what is placed of it, or from this atom */
    const fragment = fragmentOf(first.id, neighbours);
    const queue = fragment.filter(id => placed.has(id));
    if (!queue.length) {
      const origin = startOf();
      start = undefined;
      /* a ring system to start from, where the fragment has one */
      const ringAtom = fragment.find(id => systemOf.has(id));
      if (ringAtom) {
        queue.push(...placeSystem(ringAtom, origin, undefined));
      } else {
        put(present(fragment[0], 'fragment[0]'), origin);
        queue.push(present(fragment[0], 'fragment[0]'));
      }
    }
    while (queue.length) {
      const id = present(queue.shift(), 'queue.shift()');
      const around = neighbours.get(id) ?? [];
      const free = around.filter(one => !placed.has(one));
      if (!free.length) {
        continue;
      }
      const at = pointOf(id);
      const occupied = around.filter(one => placed.has(one)).map(pointOf);
      const firstNeighbour = around.find(one => placed.has(one));
      const before = firstNeighbour
        ? (neighbours.get(firstNeighbour) ?? []).find(one => one !== id && placed.has(one))
        : undefined;
      const angles = anglesFor(at, occupied, free.length, {
        linear: isLinear(molecule, id),
        ...(before ? { before: pointOf(before) } : {}),
      });
      free.forEach((next, i) => {
        if (placed.has(next)) {
          return;
        }
        const angle = present(angles[i], 'angles[i]');
        const point = along(at, angle, length);
        if (wholeSystemMissing(next)) {
          queue.push(...placeSystem(next, point, angle));
        } else {
          put(next, point);
          queue.push(next);
        }
      });
    }
  }
}

/* the atoms joined to one by bonds */
function fragmentOf(id: string, neighbours: Map<string, string[]>): string[] {
  const seen = new Set([id]);
  const queue = [id];
  for (let at = 0; at < queue.length; at++) {
    for (const next of neighbours.get(present(queue[at], 'queue[at]')) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return queue;
}

/** Lays a molecule out anew, as Clean Up does: every atom placed as placeMissing places them, around where the
    molecule was. */
export function laidOutAgain(molecule: Molecule, length: number): void {
  if (!molecule.atoms.length) {
    return;
  }
  const was = centroidOf(molecule.atoms);
  for (const atom of molecule.atoms) {
    atom.unplaced = true;
  }
  placeMissing(molecule, length, { x: 0, y: 0 });
  const now = centroidOf(molecule.atoms);
  for (const atom of molecule.atoms) {
    atom.x += was.x - now.x;
    atom.y += was.y - now.y;
    delete atom.unplaced;
  }
}

/** The direction in which a new bond leaves an atom: where it has the most room, zigzagging from a chain. */
export function sproutAngle(molecule: Molecule, atom: Atom): number {
  const byId = new Map(molecule.atoms.map(one => [one.id, one]));
  const neighbours = neighboursOf(molecule);
  const around = (neighbours.get(atom.id) ?? []).map(id => present(byId.get(id), 'byId.get(id)')).filter(Boolean);
  const before =
    around.length === 1
      ? (neighbours.get(present(around[0], 'around[0]').id) ?? [])
          .map(id => present(byId.get(id), 'byId.get(id)'))
          .find(one => one && one.id !== atom.id)
      : undefined;
  return present(
    anglesFor(atom, around, 1, { linear: isLinear(molecule, atom.id), ...(before ? { before } : {}) })[0],
    'anglesFor(atom, around, 1, { linear: isLinear(molecule, a...',
  );
}

/** A point at a length from another, in a direction. */
export const pointAlong = along;
/** The direction from one point to another. */
export const directionOf = angleOf;
/** Which side of the line from a through b a point is on: positive to its left. */
export const sideOfLine = sideOf;
