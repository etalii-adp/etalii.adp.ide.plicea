/* What a person and the agent do to a structural formula, each an operation on the structure (model.ts) that the
   designer then writes back as splices of the file's text (write.ts): an atom put down, a bond drawn from an atom in
   the direction with the most room or between two atoms, a bond's order cycled, a ring fused on a bond or hung on an
   atom, a group (methyl, hydroxyl, phenyl, carboxyl and the rest) or a whole molecule from its SMILES added, an
   element, charge, isotope or count of hydrogens set, atoms moved, turned and flipped, a molecule laid out again
   (Clean Up), hydrogens drawn as atoms or folded back into their atoms, and atoms and bonds taken away. Every one of
   them answers what it made or changed, as the elements the designer selects afterwards; what cannot be done is
   refused with why, before anything changed. Nothing here reads a file or draws. */
import { isElement, symbolOf } from './elements';
import { implicitHydrogens, neighboursOf } from './chemistry';
import { anglesFor, type Point } from './layout';
import { centroidOf, directionOf, laidOutAgain, pointAlong, sproutAngle } from './place-missing';
import {
  bondBetween,
  bondIn,
  bondLengthOf,
  bondsOf,
  otherEnd,
  type Atom,
  type Bond,
  type Molecule,
  type Structure,
} from './model';
import type { BondOrder } from './read';
import { newAtomId, newBondId, newMoleculeId } from './write';
import { moleculeOf, atomIds, atomKey, atomOf, bondIds, partsOf, bondKey } from './edit/parts';

/** A new molecule, empty, at the end. */
export function addMolecule(structure: Structure, title?: string): Molecule {
  const molecule: Molecule = {
    id: newMoleculeId(structure.molecules.map(one => one.id)),
    ...(title ? { title } : {}),
    atoms: [],
    bonds: [],
  };
  structure.molecules.push(molecule);
  return molecule;
}
/* the molecule something new goes into: the one named, else a new one, since what is bonded to nothing is a molecule
   of its own (as a ring put down beside the others) */
export function intoMolecule(structure: Structure, id?: string): Molecule {
  if (id) {
    return moleculeOf(structure, id);
  }
  return addMolecule(structure);
}

/** An element written in any case, refused where it is none. */
export function elementArg(written: string): string {
  const symbol = symbolOf(written);
  if (!symbol) {
    throw new Error(`"${written}" is no element: write it by its symbol, as C, N, O, Cl or Br.`);
  }
  return symbol;
}

/** Puts an atom down at a point, alone, in a molecule. Answers its key. */
export function addAtom(structure: Structure, element: string, at: Point, molecule?: string): string {
  const into = intoMolecule(structure, molecule);
  const atom: Atom = { id: newAtomId(atomIds(structure)), element: elementArg(element), x: at.x, y: at.y };
  into.atoms.push(atom);
  return atomKey(into.id, atom.id);
}

/** Draws a bond from an atom to a new atom of an element, in the direction with the most room, or in the one given.
    Answers the new atom's key. */
export function sprout(
  structure: Structure,
  molecule: string,
  from: string,
  element = 'C',
  order: BondOrder = 1,
  angle?: number,
): string {
  const into = moleculeOf(structure, molecule);
  const atom = atomOf(into, from);
  const length = bondLengthOf(structure);
  const direction = angle ?? sproutAngle(into, atom);
  const point = pointAlong(atom, direction, length);
  const made: Atom = { id: newAtomId(atomIds(structure)), element: elementArg(element), x: point.x, y: point.y };
  into.atoms.push(made);
  into.bonds.push({ id: newBondId(bondIds(structure)), from: atom.id, to: made.id, order });
  return atomKey(into.id, made.id);
}

/** Draws a bond between two atoms, or gives the one between them this order. Atoms of two molecules make one molecule
    of both. Answers the bond's key. */
export function bondAtoms(structure: Structure, a: string, b: string, order: BondOrder = 1, stereo?: string): string {
  const one = partsOf(a);
  const other = partsOf(b);
  if (one?.what !== 'atom' || other?.what !== 'atom') {
    throw new Error('A bond joins two atoms.');
  }
  if (one.molecule === other.molecule && one.id === other.id) {
    throw new Error('A bond joins two different atoms.');
  }
  const first = moleculeOf(structure, one.molecule);
  atomOf(first, one.id);
  if (one.molecule !== other.molecule) {
    const second = moleculeOf(structure, other.molecule);
    atomOf(second, other.id);
    first.atoms.push(...second.atoms);
    first.bonds.push(...second.bonds);
    structure.molecules.splice(structure.molecules.indexOf(second), 1);
  }
  const there = bondBetween(first, one.id, other.id);
  if (there) {
    there.order = order;
    if (stereo !== undefined) {
      setStereo(there, stereo || undefined, one.id);
    }
    return bondKey(first.id, there.id);
  }
  const bond: Bond = { id: newBondId(bondIds(structure)), from: one.id, to: other.id, order };
  if (stereo) {
    bond.stereo = stereo;
  }
  first.bonds.push(bond);
  return bondKey(first.id, bond.id);
}

/** The next order of a bond, as a click on it with the bond tool gives: single, double, triple, single again. */
export const nextOrder = (order: BondOrder): BondOrder => (order === 1 ? 2 : order === 2 ? 3 : 1);

/** Gives a bond stereo, from the atom named (its narrow end): a wedge or a hash set again on the same bond turns it
    round, as ChemDraw does. */
export function setStereo(bond: Bond, stereo: string | undefined, from?: string): void {
  if (!stereo) {
    delete bond.stereo;
    return;
  }
  if (from && from !== bond.from) {
    [bond.from, bond.to] = [bond.to, bond.from];
  }
  bond.stereo = stereo;
  if (bond.order !== 1) {
    bond.order = 1;
  }
}

/** Sets the element of an atom; its explicit count of hydrogens goes, so that they follow from the new element. */
export function setElement(atom: Atom, element: string): void {
  atom.element = elementArg(element);
  delete atom.hydrogens;
}

/** Sets or changes the charge of an atom. */
export function setCharge(atom: Atom, charge: number): void {
  if (!Number.isInteger(charge) || Math.abs(charge) > 8) {
    throw new Error('A charge is a whole number from -8 to 8.');
  }
  if (charge) {
    atom.charge = charge;
  } else {
    delete atom.charge;
  }
}

/** Takes atoms and bonds away, by their keys: an atom with its bonds; a molecule left with no atoms goes. */
export function removeParts(structure: Structure, keys: readonly string[]): void {
  for (const key of keys) {
    const parts = partsOf(key);
    if (!parts) {
      continue;
    }
    const molecule = structure.molecules.find(one => one.id === parts.molecule);
    if (!molecule) {
      continue;
    }
    if (parts.what === 'molecule') {
      structure.molecules.splice(structure.molecules.indexOf(molecule), 1);
      continue;
    }
    if (parts.what === 'bond') {
      molecule.bonds = molecule.bonds.filter(bond => bond.id !== parts.id);
    } else {
      molecule.atoms = molecule.atoms.filter(atom => atom.id !== parts.id);
      molecule.bonds = molecule.bonds.filter(bond => bond.from !== parts.id && bond.to !== parts.id);
    }
  }
  structure.molecules = structure.molecules.filter(molecule => molecule.atoms.length);
}

/** The atoms of some keys: an atom by itself, a bond by its two atoms and a molecule by all of its own. */
export function atomsOfKeys(structure: Structure, keys: readonly string[]): Array<{ molecule: Molecule; atom: Atom }> {
  const found = new Map<Atom, { molecule: Molecule; atom: Atom }>();
  for (const key of keys) {
    const parts = partsOf(key);
    const molecule = parts && structure.molecules.find(one => one.id === parts.molecule);
    if (!parts || !molecule) {
      continue;
    }
    const ids =
      parts.what === 'atom'
        ? [parts.id]
        : parts.what === 'bond'
          ? (() => {
              const bond = molecule.bonds.find(one => one.id === parts.id);
              return bond ? [bond.from, bond.to] : [];
            })()
          : molecule.atoms.map(atom => atom.id);
    for (const id of ids) {
      const atom = molecule.atoms.find(one => one.id === id);
      if (atom) {
        found.set(atom, { molecule, atom });
      }
    }
  }
  return [...found.values()];
}

/** Moves the atoms of some keys by a distance, in CML's units. */
export function moveParts(structure: Structure, keys: readonly string[], dx: number, dy: number): void {
  for (const { atom } of atomsOfKeys(structure, keys)) {
    atom.x += dx;
    atom.y += dy;
  }
}
/** Turns the atoms of some keys around their middle, by degrees counterclockwise. */
export function rotateParts(structure: Structure, keys: readonly string[], degrees: number): void {
  const atoms = atomsOfKeys(structure, keys).map(one => one.atom);
  const centre = centroidOf(atoms);
  const turn = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  for (const atom of atoms) {
    const [dx, dy] = [atom.x - centre.x, atom.y - centre.y];
    atom.x = centre.x + dx * cos - dy * sin;
    atom.y = centre.y + dx * sin + dy * cos;
  }
}
/** Mirrors the atoms of some keys around their middle: left to right (horizontal) or top to bottom. A wedge stays a
    wedge seen from the other side, so it becomes a hash, as a flip does in ChemDraw. */
export function flipParts(structure: Structure, keys: readonly string[], horizontal: boolean): void {
  const found = atomsOfKeys(structure, keys);
  const centre = centroidOf(found.map(one => one.atom));
  for (const { atom } of found) {
    if (horizontal) {
      atom.x = 2 * centre.x - atom.x;
    } else {
      atom.y = 2 * centre.y - atom.y;
    }
  }
  const moved = new Set(found.map(one => one.atom.id));
  for (const molecule of new Set(found.map(one => one.molecule))) {
    for (const bond of molecule.bonds) {
      if (moved.has(bond.from) && moved.has(bond.to) && (bond.stereo === 'W' || bond.stereo === 'H')) {
        bond.stereo = bond.stereo === 'W' ? 'H' : 'W';
      }
    }
  }
}

/** Lays a molecule out anew, every bond of one length and every ring regular, around where it was (Clean Up). */
export function cleanUp(structure: Structure, molecule: string): void {
  laidOutAgain(moleculeOf(structure, molecule), bondLengthOf(structure));
}

/** Draws the hydrogens of atoms as atoms of their own, each by a bond in the direction with the most room. Answers
    the keys of the hydrogens. */
export function showHydrogens(structure: Structure, keys: readonly string[]): string[] {
  const made: string[] = [];
  const length = bondLengthOf(structure);
  for (const { molecule, atom } of atomsOfKeys(structure, keys)) {
    if (atom.element === 'H') {
      continue;
    }
    const count = implicitHydrogens(molecule, atom);
    if (!count) {
      continue;
    }
    const around = bondsOf(molecule, atom.id).map(bond => atomOf(molecule, otherEnd(bond, atom.id)));
    const angles = anglesFor(atom, around, count);
    const hydrogens = atom.hydrogens;
    for (const angle of angles) {
      const point = pointAlong(atom, angle, length * 0.75);
      const h: Atom = { id: newAtomId(atomIds(structure)), element: 'H', x: point.x, y: point.y };
      molecule.atoms.push(h);
      molecule.bonds.push({ id: newBondId(bondIds(structure)), from: atom.id, to: h.id, order: 1 });
      made.push(atomKey(molecule.id, h.id));
    }
    if (hydrogens !== undefined) {
      atom.hydrogens = hydrogens;
    }
  }
  return made;
}
/** Takes the hydrogens drawn as atoms of their own back into the atoms they are bonded to (a hydrogen with a charge,
    an isotope or a wedge stays drawn). */
export function hideHydrogens(structure: Structure, keys: readonly string[]): void {
  for (const { molecule, atom } of atomsOfKeys(structure, keys)) {
    const hydrogens = bondsOf(molecule, atom.id)
      .filter(bond => bond.order === 1 && !bond.stereo)
      .map(bond => molecule.atoms.find(one => one.id === otherEnd(bond, atom.id)))
      .filter(
        (one): one is Atom =>
          !!one && one.element === 'H' && !one.charge && !one.isotope && bondsOf(molecule, one.id).length === 1,
      );
    if (!hydrogens.length) {
      continue;
    }
    const gone = new Set(hydrogens.map(one => one.id));
    molecule.atoms = molecule.atoms.filter(one => !gone.has(one.id));
    molecule.bonds = molecule.bonds.filter(bond => !gone.has(bond.from) && !gone.has(bond.to));
  }
}
/** The atom nearest a point within a distance, where there is one. */
export function atomNear(
  structure: Structure,
  at: Point,
  within: number,
): { molecule: Molecule; atom: Atom } | undefined {
  let best: { molecule: Molecule; atom: Atom } | undefined;
  let distance = within;
  for (const molecule of structure.molecules) {
    for (const atom of molecule.atoms) {
      const d = Math.hypot(atom.x - at.x, atom.y - at.y);
      if (d < distance) {
        distance = d;
        best = { molecule, atom };
      }
    }
  }
  return best;
}

/** Whether an element can be written in CML's elementType: one of the periodic table. */
export const knownElement = isElement;
/** The direction from one atom to another. */
export const directionBetween = (from: Point, to: Point): number => directionOf(from, to);
export { bondIn, neighboursOf };
