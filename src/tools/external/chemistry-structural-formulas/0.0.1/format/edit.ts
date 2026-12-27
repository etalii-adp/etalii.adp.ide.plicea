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
import { readSmiles } from './smiles';
import { anglesFor, ringOnBond, type Point } from './layout';
import {
  centroidOf,
  directionOf,
  laidOutAgain,
  placeMissing,
  pointAlong,
  ringAround,
  ringFromAtom,
  sideOfLine,
  sproutAngle,
} from './place-missing';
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
import { present } from '../../../../../core/platform/present';

/* what the designer calls an atom, a bond and a molecule: a letter, the molecule's id and the atom's or bond's */
export const atomKey = (molecule: string, atom: string): string => `a:${molecule}/${atom}`;
export const bondKey = (molecule: string, bond: string): string => `b:${molecule}/${bond}`;
export const moleculeKey = (molecule: string): string => `m:${molecule}`;
/** What an element of the designer names: an atom, a bond or a molecule, by the molecule's id and its own. */
export function partsOf(key: string): { what: 'atom' | 'bond' | 'molecule'; molecule: string; id: string } | undefined {
  const found = /^([abm]):([^/\s]+)(?:\/(\S+))?$/.exec(key);
  if (!found) {
    return undefined;
  }
  const what = found[1] === 'a' ? 'atom' : found[1] === 'b' ? 'bond' : 'molecule';
  if (what !== 'molecule' && !found[3]) {
    return undefined;
  }
  return { what, molecule: present(found[2], 'found[2]'), id: found[3] ?? present(found[2], 'found[2]') };
}

/* the molecule of an id, refused where there is none */
export function moleculeOf(structure: Structure, id: string): Molecule {
  const molecule = structure.molecules.find(one => one.id === id);
  if (!molecule) {
    throw new Error(`No molecule has the id "${id}".`);
  }
  return molecule;
}
/* an atom of a molecule, refused where there is none */
export function atomOf(molecule: Molecule, id: string): Atom {
  const atom = molecule.atoms.find(one => one.id === id);
  if (!atom) {
    throw new Error(`The molecule ${molecule.title ? `"${molecule.title}"` : molecule.id} has no atom "${id}".`);
  }
  return atom;
}
/* The bond of a molecule with an id, refusing one it does not have. */
export function bondOf(molecule: Molecule, id: string): Bond {
  const bond = molecule.bonds.find(one => one.id === id);
  if (!bond) {
    throw new Error(`The molecule ${molecule.title ? `"${molecule.title}"` : molecule.id} has no bond "${id}".`);
  }
  return bond;
}

/** Gives every atom that has no place one, and writes it from here on: done before every change, so that the
    structure that is written has every atom where it was drawn. */
export function settle(structure: Structure): void {
  const length = bondLengthOf(structure);
  for (const molecule of structure.molecules) {
    placeMissing(molecule, length);
    for (const atom of molecule.atoms) {
      delete atom.unplaced;
    }
  }
}

/* the ids taken in a structure, of atoms and bonds, so that a new one is none of them */
const atomIds = (structure: Structure): string[] => structure.molecules.flatMap(one => one.atoms.map(atom => atom.id));
const bondIds = (structure: Structure): string[] => structure.molecules.flatMap(one => one.bonds.map(bond => bond.id));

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
function intoMolecule(structure: Structure, id?: string): Molecule {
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

/** The molecule an element of the designer is part of, where it is one. */
export function moleculeOfKey(structure: Structure, key: string): Molecule | undefined {
  const parts = partsOf(key);
  return parts ? structure.molecules.find(one => one.id === parts.molecule) : undefined;
}
/** The atom of an element of the designer, where it names one. */
export function atomOfKey(structure: Structure, key: string): { molecule: Molecule; atom: Atom } | undefined {
  const parts = partsOf(key);
  if (parts?.what !== 'atom') {
    return undefined;
  }
  /* an atom without an id is called by its place in its molecule, as one of every other is */
  const molecule = structure.molecules.find(one => one.id === parts.molecule);
  const atom = molecule?.atoms.find(one => one.id === parts.id);
  return molecule && atom ? { molecule, atom } : undefined;
}
/** The bond of an element of the designer, where it names one. */
export function bondOfKey(structure: Structure, key: string): { molecule: Molecule; bond: Bond } | undefined {
  const parts = partsOf(key);
  if (parts?.what !== 'bond') {
    return undefined;
  }
  const molecule = structure.molecules.find(one => one.id === parts.molecule);
  const bond = molecule?.bonds.find(one => one.id === parts.id);
  return molecule && bond ? { molecule, bond } : undefined;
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
