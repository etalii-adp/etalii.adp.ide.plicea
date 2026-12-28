/* The atoms, bonds and molecules of a drawing, by their keys. */
import { present } from '../../../../../../core/platform/present';
import { type Structure, type Molecule, type Atom, type Bond, bondLengthOf } from '../model';
import { placeMissing } from '../place-missing';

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
export const atomIds = (structure: Structure): string[] =>
  structure.molecules.flatMap(one => one.atoms.map(atom => atom.id));

export const bondIds = (structure: Structure): string[] =>
  structure.molecules.flatMap(one => one.bonds.map(bond => bond.id));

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
