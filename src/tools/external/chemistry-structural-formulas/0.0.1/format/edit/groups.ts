/* Adds rings, groups and whole molecules to a drawing. */
import { type Molecule, type Bond, bondsOf, type Structure, bondLengthOf, type Atom, bondBetween } from '../model';
import type { BondOrder } from '../read';
import { present } from '../../../../../../core/platform/present';
import { type Point, ringOnBond } from '../layout';
import { partsOf, moleculeOf, bondOf, atomOf, atomIds, bondIds, atomKey, moleculeKey } from './parts';
import {
  sideOfLine,
  sproutAngle,
  ringFromAtom,
  pointAlong,
  ringAround,
  placeMissing,
  centroidOf,
} from '../place-missing';
import { newAtomId, newBondId } from '../write';
import { intoMolecule, addMolecule } from '../edit';
import { readSmiles } from '../smiles';
import { implicitHydrogens } from '../chemistry';

/* the order of the bonds of a new ring: all single, or, for an aromatic ring, single and double in turn, starting so
   that a bond it shares keeps its order and an atom that has a double bond outside the ring gets no second one */
function ringOrders(
  molecule: Molecule,
  ids: readonly string[],
  aromatic: boolean,
  existing: ReadonlyArray<Bond | undefined>,
): BondOrder[] {
  if (!aromatic) {
    return ids.map(() => 1);
  }
  const size = ids.length;
  const hasDouble = (id: string): boolean => bondsOf(molecule, id).some(bond => bond.order === 2 || bond.order === 'A');
  let best: BondOrder[] = [];
  let fewest = Infinity;
  for (const phase of [0, 1]) {
    const trial: BondOrder[] = ids.map((_, i) => (i % 2 === phase ? 2 : 1));
    let clashes = 0;
    trial.forEach((order, i) => {
      const there = existing[i];
      if (there && there.order !== order) {
        clashes += 10;
      }
      if (
        order === 2 &&
        !there &&
        (hasDouble(present(ids[i], 'ids[i]')) || hasDouble(present(ids[(i + 1) % size], 'ids[(i + 1) % size]')))
      ) {
        clashes++;
      }
    });
    if (clashes < fewest) {
      fewest = clashes;
      best = trial;
    }
  }
  return best;
}

/** Adds a ring of a size, aromatic (a benzene ring for six) or saturated: fused on a bond, on the side of it with the
    most room; hung on an atom by a new bond, or, with spiro, sharing that atom; or alone at a point. Answers the keys
    of its atoms. */
export function addRing(
  structure: Structure,
  size: number,
  aromatic: boolean,
  on: { bond: string } | { atom: string; spiro?: boolean } | { at: Point; molecule?: string },
): string[] {
  if (!Number.isInteger(size) || size < 3 || size > 12) {
    throw new Error('A ring has 3 to 12 atoms.');
  }
  if (aromatic && size % 2) {
    throw new Error('An aromatic ring of single and double bonds in turn has an even number of atoms.');
  }
  const length = bondLengthOf(structure);
  let molecule: Molecule;
  let ids: string[];
  let points: Point[];
  if ('bond' in on) {
    const parts = partsOf(on.bond);
    if (parts?.what !== 'bond') {
      throw new Error(`"${on.bond}" is no bond.`);
    }
    molecule = moleculeOf(structure, parts.molecule);
    const bond = bondOf(molecule, parts.id);
    const a = atomOf(molecule, bond.from);
    const b = atomOf(molecule, bond.to);
    /* the side of the bond with fewer atoms near it */
    const near = (side: number): number =>
      molecule.atoms.filter(
        atom =>
          atom !== a &&
          atom !== b &&
          Math.sign(sideOfLine(a, b, atom)) === side &&
          Math.hypot(atom.x - (a.x + b.x) / 2, atom.y - (a.y + b.y) / 2) < length * 2,
      ).length;
    const side = near(1) <= near(-1) ? 1 : -1;
    points = ringOnBond(a, b, size, side);
    ids = [a.id, b.id];
  } else if ('atom' in on) {
    const parts = partsOf(on.atom);
    if (parts?.what !== 'atom') {
      throw new Error(`"${on.atom}" is no atom.`);
    }
    molecule = moleculeOf(structure, parts.molecule);
    const atom = atomOf(molecule, parts.id);
    const direction = sproutAngle(molecule, atom);
    if (on.spiro) {
      points = ringFromAtom(atom, direction, size, length);
      ids = [atom.id];
    } else {
      const start = pointAlong(atom, direction, length);
      points = ringFromAtom(start, direction, size, length);
      const first: Atom = { id: newAtomId(atomIds(structure)), element: 'C', x: start.x, y: start.y };
      molecule.atoms.push(first);
      molecule.bonds.push({ id: newBondId(bondIds(structure)), from: atom.id, to: first.id, order: 1 });
      ids = [first.id];
    }
  } else {
    molecule = intoMolecule(structure, on.molecule);
    points = ringAround(on.at, size, length);
    ids = [];
  }
  /* the atoms of the ring: those it shares, then new carbons, each at its corner */
  for (let i = ids.length; i < size; i++) {
    const atom: Atom = {
      id: newAtomId(atomIds(structure)),
      element: 'C',
      x: present(points[i], 'points[i]').x,
      y: present(points[i], 'points[i]').y,
    };
    molecule.atoms.push(atom);
    ids.push(atom.id);
  }
  const existing = ids.map((id, i) => bondBetween(molecule, id, present(ids[(i + 1) % size], 'ids[(i + 1) % size]')));
  const orders = ringOrders(molecule, ids, aromatic, existing);
  ids.forEach((id, i) => {
    const next = present(ids[(i + 1) % size], 'ids[(i + 1) % size]');
    const there = existing[i];
    if (there) {
      return;
    }
    molecule.bonds.push({
      id: newBondId(bondIds(structure)),
      from: id,
      to: next,
      order: present(orders[i], 'orders[i]'),
    });
  });
  return ids.map(id => atomKey(molecule.id, id));
}

/* puts the atoms and bonds of a SMILES into a molecule, without places; answers their ids in the SMILES' order */
function graphInto(structure: Structure, molecule: Molecule, smiles: string): string[] {
  const graph = readSmiles(smiles);
  const ids: string[] = [];
  for (const atom of graph.atoms) {
    const id = newAtomId(atomIds(structure));
    molecule.atoms.push({
      id,
      element: atom.element,
      x: 0,
      y: 0,
      unplaced: true,
      ...(atom.charge ? { charge: atom.charge } : {}),
      ...(atom.isotope ? { isotope: atom.isotope } : {}),
    });
    ids.push(id);
  }
  /* a bracket atom's hydrogens are kept where they are not what its valence gives */
  graph.atoms.forEach((atom, i) => {
    if (atom.hydrogens === undefined) {
      return;
    }
    const made = present(
      molecule.atoms.find(one => one.id === ids[i]),
      'molecule.atoms.find(one => one.id === ids[i])',
    );
    made.hydrogens = atom.hydrogens;
  });
  for (const bond of graph.bonds) {
    molecule.bonds.push({
      id: newBondId(bondIds(structure)),
      from: present(ids[bond.from], 'ids[bond.from]'),
      to: present(ids[bond.to], 'ids[bond.to]'),
      order: bond.order,
    });
  }
  /* a bracket hydrogen count that is what the valence gives anyway is not written */
  for (const id of ids) {
    const atom = present(
      molecule.atoms.find(one => one.id === id),
      'molecule.atoms.find(one => one.id === id)',
    );
    if (atom.hydrogens === undefined) {
      continue;
    }
    const said = atom.hydrogens;
    delete atom.hydrogens;
    if (implicitHydrogens(molecule, atom) !== said) {
      atom.hydrogens = said;
    }
  }
  return ids;
}

/** Adds a group from its SMILES to an atom, by a bond from that atom to the group's first atom, laid out away from what
    the atom has; or, given no atom, at a point. Answers the keys of its atoms. */
export function addGroup(
  structure: Structure,
  smiles: string,
  on: { atom: string; order?: BondOrder } | { at: Point; molecule?: string },
): string[] {
  const length = bondLengthOf(structure);
  if ('atom' in on) {
    const parts = partsOf(on.atom);
    if (parts?.what !== 'atom') {
      throw new Error(`"${on.atom}" is no atom.`);
    }
    const molecule = moleculeOf(structure, parts.molecule);
    const atom = atomOf(molecule, parts.id);
    settleMolecule(molecule, length);
    const ids = graphInto(structure, molecule, smiles);
    molecule.bonds.push({
      id: newBondId(bondIds(structure)),
      from: atom.id,
      to: present(ids[0], 'ids[0]'),
      order: on.order ?? 1,
    });
    placeMissing(molecule, length);
    for (const id of ids) {
      delete present(
        molecule.atoms.find(one => one.id === id),
        'molecule.atoms.find(one => one.id === id)',
      ).unplaced;
    }
    return ids.map(id => atomKey(molecule.id, id));
  }
  const molecule = intoMolecule(structure, on.molecule);
  settleMolecule(molecule, length);
  const ids = graphInto(structure, molecule, smiles);
  placeMissing(molecule, length, on.at);
  /* the group's middle where it was put */
  const added = molecule.atoms.filter(atom => ids.includes(atom.id));
  const middle = centroidOf(added);
  for (const atom of added) {
    atom.x += on.at.x - middle.x;
    atom.y += on.at.y - middle.y;
    delete atom.unplaced;
  }
  return ids.map(id => atomKey(molecule.id, id));
}

const settleMolecule = (molecule: Molecule, length: number): void => {
  placeMissing(molecule, length);
  for (const atom of molecule.atoms) {
    delete atom.unplaced;
  }
};

/** Adds a whole molecule from its SMILES, laid out, with a title, to the right of what is there or at a point. Answers
    its key. */
export function addSmilesMolecule(structure: Structure, smiles: string, title?: string, at?: Point): string {
  const length = bondLengthOf(structure);
  const right = structure.molecules.flatMap(one => one.atoms).reduce((most, atom) => Math.max(most, atom.x), -Infinity);
  const molecule = addMolecule(structure, title);
  try {
    graphInto(structure, molecule, smiles);
  } catch (error) {
    structure.molecules.pop();
    throw error;
  }
  placeMissing(molecule, length, { x: 0, y: 0 });
  const middle = centroidOf(molecule.atoms);
  const left = Math.min(...molecule.atoms.map(atom => atom.x));
  const target = at ?? (Number.isFinite(right) ? { x: right + length * 2 + (middle.x - left), y: 0 } : { x: 0, y: 0 });
  for (const atom of molecule.atoms) {
    atom.x += target.x - middle.x;
    atom.y += target.y - middle.y;
    delete atom.unplaced;
  }
  return moleculeKey(molecule.id);
}
