/* A structural formula as the designer, its operations and the agent change it: molecules of atoms and the bonds
   between them, plain data with nothing of where they are written. It is made from what a CML file holds (structureOf),
   changed by the operations (edit.ts), and written back as splices of the file's text (write.ts), which compares it
   with what the file held atom by atom and bond by bond, so that only what changed is written.

   A place is in the units of CML's x2 and y2, which are ångströms by custom: y grows upwards, as on paper. */
import type { BondOrder, CmlDocument } from './read';
import { present } from '../../../../../core/platform/present';

export interface Atom {
  /* its id: what the bonds name it by */
  id: string;
  element: string;
  x: number;
  y: number;
  charge?: number;
  isotope?: number;
  /* the hydrogens it carries as its file says (hydrogenCount); where it says none, they follow from its valence */
  hydrogens?: number | undefined;
  /* its spin multiplicity: 2 for a radical */
  radical?: number;
  /* true where its file gives it no place, so that the designer placed it */
  unplaced?: boolean;
}
export interface Bond {
  /* its id, or @ and its place where its file gives it none */
  id: string;
  /* the atoms it joins; a wedge or a hash starts narrow at from */
  from: string;
  to: string;
  order: BondOrder;
  /* W for a wedge (towards the viewer), H for a hash (away from the viewer); C and T as CML writes cis and trans */
  stereo?: string;
}
export interface Molecule {
  /* its id, or @ and its place where its file gives it none */
  id: string;
  title?: string;
  atoms: Atom[];
  bonds: Bond[];
}
export interface Structure {
  molecules: Molecule[];
}

/* the length of a bond as the designer draws a new one, in CML's units: the 1.5 that JChemPaint and the CDK write */
export const BOND_LENGTH = 1.5;

/** The structure a CML file holds: every molecule with its atoms and bonds. An atom its file gives no place is marked
    unplaced, and is placed by placeMissing (layout.ts) before it is drawn. */
export function structureOf(document: CmlDocument): Structure {
  return {
    molecules: document.molecules.map(molecule => ({
      id: molecule.key,
      ...(molecule.title !== undefined ? { title: molecule.title } : molecule.name ? { title: molecule.name } : {}),
      atoms: molecule.atoms.map(atom => ({
        id: atom.key,
        element: atom.element,
        x: atom.x ?? 0,
        y: atom.y ?? 0,
        ...(atom.charge ? { charge: atom.charge } : {}),
        ...(atom.isotope ? { isotope: atom.isotope } : {}),
        ...(atom.hydrogens !== undefined ? { hydrogens: atom.hydrogens } : {}),
        ...(atom.radical ? { radical: atom.radical } : {}),
        ...(atom.x === undefined ? { unplaced: true } : {}),
      })),
      bonds: molecule.bonds.map(bond => ({
        id: bond.key,
        from: bond.from,
        to: bond.to,
        order: bond.order,
        ...(bond.stereo ? { stereo: bond.stereo } : {}),
      })),
    })),
  };
}

/** The molecule that holds an atom, and the atom. */
export function atomIn(structure: Structure, id: string): { molecule: Molecule; atom: Atom } | undefined {
  for (const molecule of structure.molecules) {
    const atom = molecule.atoms.find(one => one.id === id);
    if (atom) {
      return { molecule, atom };
    }
  }
  return undefined;
}
/** The molecule that holds a bond, and the bond. */
export function bondIn(structure: Structure, id: string): { molecule: Molecule; bond: Bond } | undefined {
  for (const molecule of structure.molecules) {
    const bond = molecule.bonds.find(one => one.id === id);
    if (bond) {
      return { molecule, bond };
    }
  }
  return undefined;
}
/** The bonds of an atom in its molecule. */
export const bondsOf = (molecule: Molecule, id: string): Bond[] =>
  molecule.bonds.filter(bond => bond.from === id || bond.to === id);
/** The atom at the other end of a bond. */
export const otherEnd = (bond: Bond, id: string): string => (bond.from === id ? bond.to : bond.from);
/** The bond between two atoms, where there is one. */
export const bondBetween = (molecule: Molecule, a: string, b: string): Bond | undefined =>
  molecule.bonds.find(bond => (bond.from === a && bond.to === b) || (bond.from === b && bond.to === a));
/** The atoms of a molecule by their ids. */
export const atomsById = (molecule: Molecule): Map<string, Atom> =>
  new Map(molecule.atoms.map(atom => [atom.id, atom]));

/** How many a bond counts for in the valence of its atoms: an aromatic bond one and a half. */
export const orderValue = (order: BondOrder): number => (order === 'A' ? 1.5 : order);

/** The length of a bond the molecules draw: the middle of theirs, or BOND_LENGTH where they have none. */
export function bondLengthOf(structure: Structure): number {
  const lengths: number[] = [];
  for (const molecule of structure.molecules) {
    const atoms = atomsById(molecule);
    for (const bond of molecule.bonds) {
      const a = atoms.get(bond.from);
      const b = atoms.get(bond.to);
      if (a && b && !a.unplaced && !b.unplaced) {
        const length = Math.hypot(a.x - b.x, a.y - b.y);
        if (length > 1e-6) {
          lengths.push(length);
        }
      }
    }
  }
  if (!lengths.length) {
    return BOND_LENGTH;
  }
  lengths.sort((a, b) => a - b);
  return present(lengths[Math.floor(lengths.length / 2)], 'lengths[Math.floor(lengths.length / 2)]');
}
