/* What follows from a structure as a chemist reads it: the hydrogens each atom carries without their being drawn, from
   its element, its charge and its bonds, as every structure editor counts them (JChemPaint, Molsketch, ChemDraw,
   MarvinSketch); whether an atom has more bonds than its element takes; the molecular formula in the order of the Hill
   system, the molar mass and the exact mass; the bonds that are part of a ring, and the smallest ring of each, which
   says on which side the second line of a double bond in a ring is drawn; and the fragments a molecule falls apart in.
   Nothing here reads a file or draws. */
import { isElement, monoisotopicOf, valencesOf, weightOf } from './elements';
import { atomsById, bondsOf, orderValue, otherEnd, type Atom, type Bond, type Molecule } from './model';
import { textOrder } from '../../../../../core/platform/texts/order';
import { present } from '../../../../../core/platform/present';

/** How many an atom's bonds count for, as its valence is filled by them: an aromatic atom counts one for each of its
    aromatic bonds and one more for the double bond it shares, as the aromatic carbon of benzene fills four with two
    such bonds and a hydrogen. A radical counts for one (a carbene two) besides. */
export function bondSum(molecule: Molecule, atom: Atom): number {
  let sum = 0;
  let aromatic = 0;
  for (const bond of bondsOf(molecule, atom.id)) {
    if (bond.order === 'A') {
      aromatic++;
    } else {
      sum += orderValue(bond.order);
    }
  }
  sum += aromatic + (aromatic ? 1 : 0);
  if (atom.radical === 2) {
    sum += 1;
  }
  if (atom.radical === 3) {
    sum += 2;
  }
  return sum;
}

/** The hydrogens an atom carries that are not drawn as atoms of their own: what its file says (hydrogenCount, which
    counts the drawn ones as well), else what its lowest valence that its bonds fit leaves over. A metal or a noble gas
    carries none. */
export function implicitHydrogens(molecule: Molecule, atom: Atom): number {
  if (atom.hydrogens !== undefined) {
    const drawn = bondsOf(molecule, atom.id).filter(bond => {
      const other = molecule.atoms.find(one => one.id === otherEnd(bond, atom.id));
      return other?.element === 'H';
    }).length;
    return Math.max(0, atom.hydrogens - drawn);
  }
  const valences = valencesOf(atom.element, atom.charge ?? 0);
  if (!valences.length) {
    return 0;
  }
  const sum = bondSum(molecule, atom);
  const fits = valences.find(valence => valence >= sum);
  return fits === undefined ? 0 : Math.round(fits - sum);
}

/** What is wrong with an atom as a chemist reads it, or nothing: an element that is none, or more bonds than its
    element takes with its charge. */
export function atomProblem(molecule: Molecule, atom: Atom): string | undefined {
  if (!isElement(atom.element)) {
    return atom.element
      ? `"${atom.element}" is no element of the periodic table.`
      : 'The atom names no element (elementType).';
  }
  const valences = valencesOf(atom.element, atom.charge ?? 0);
  if (!valences.length) {
    return undefined;
  }
  const sum = bondSum(molecule, atom);
  const most = present(valences.at(-1), 'valences.at(-1)');
  if (sum > most + 1e-9) {
    return `${atom.element}${chargeText(atom.charge)} takes at most ${most} bonds, and this one has ${Math.round(sum * 10) / 10}.`;
  }
  return undefined;
}

/** A charge as it is written after a symbol: +, 2-, nothing for none. */
export function chargeText(charge: number | undefined): string {
  if (!charge) {
    return '';
  }
  const size = Math.abs(charge);
  return `${size > 1 ? size : ''}${charge > 0 ? '+' : '−'}`;
}

/** How many atoms of each element a set of atoms holds, with the hydrogens they carry. */
export function elementCounts(molecule: Molecule, atoms: readonly Atom[] = molecule.atoms): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (element: string, count: number): void => {
    if (count > 0) {
      counts.set(element, (counts.get(element) ?? 0) + count);
    }
  };
  for (const atom of atoms) {
    add(atom.element || '?', 1);
    add('H', implicitHydrogens(molecule, atom));
  }
  return counts;
}

/** The molecular formula of a set of atoms in the order of the Hill system: carbon first, then hydrogen, then the
    rest by their symbols, and by their symbols alone where there is no carbon; with its charge after it. */
export function formulaOf(molecule: Molecule, atoms: readonly Atom[] = molecule.atoms): string {
  const counts = elementCounts(molecule, atoms);
  if (!counts.size) {
    return '';
  }
  const carbon = counts.has('C');
  const order = [...counts.keys()].sort((a, b) => {
    if (carbon) {
      const rank = (symbol: string): number => (symbol === 'C' ? 0 : symbol === 'H' ? 1 : 2);
      if (rank(a) !== rank(b)) {
        return rank(a) - rank(b);
      }
    }
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const charge = atoms.reduce((sum, atom) => sum + (atom.charge ?? 0), 0);
  return (
    order
      .map(symbol => `${symbol}${present(counts.get(symbol), 'counts.get(symbol)') > 1 ? counts.get(symbol) : ''}`)
      .join('') + chargeText(charge)
  );
}

/** The molar mass of a set of atoms, in g/mol, from the standard atomic weights; an atom of an isotope counts with its
    mass number. */
export function molarMassOf(molecule: Molecule, atoms: readonly Atom[] = molecule.atoms): number {
  let mass = 0;
  for (const atom of atoms) {
    mass += atom.isotope ?? weightOf(atom.element);
    mass += implicitHydrogens(molecule, atom) * weightOf('H');
  }
  return mass;
}
/** The exact (monoisotopic) mass of a set of atoms, in daltons, from the most common isotope of each element. */
export function exactMassOf(molecule: Molecule, atoms: readonly Atom[] = molecule.atoms): number {
  let mass = 0;
  for (const atom of atoms) {
    mass += atom.isotope ?? monoisotopicOf(atom.element);
    mass += implicitHydrogens(molecule, atom) * monoisotopicOf('H');
  }
  return mass;
}

/** The fragments a molecule falls apart in: each the ids of the atoms joined by bonds, in the order of the atoms. */
export function fragmentsOf(molecule: Molecule): string[][] {
  const seen = new Set<string>();
  const neighbours = neighboursOf(molecule);
  const fragments: string[][] = [];
  for (const atom of molecule.atoms) {
    if (seen.has(atom.id)) {
      continue;
    }
    const fragment: string[] = [];
    const queue = [atom.id];
    seen.add(atom.id);
    while (queue.length) {
      const id = present(queue.shift(), 'queue.shift()');
      fragment.push(id);
      for (const next of neighbours.get(id) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    fragments.push(fragment);
  }
  return fragments;
}

/** The atoms each atom is bonded to. */
export function neighboursOf(molecule: Molecule): Map<string, string[]> {
  const neighbours = new Map<string, string[]>(molecule.atoms.map(atom => [atom.id, []]));
  for (const bond of molecule.bonds) {
    neighbours.get(bond.from)?.push(bond.to);
    neighbours.get(bond.to)?.push(bond.from);
  }
  return neighbours;
}

/** The smallest ring a bond is part of, as the ids of its atoms in their order around it from the bond's from, or
    nothing for a bond in no ring: the shortest way between its atoms that does not take the bond itself. */
export function smallestRingOf(
  molecule: Molecule,
  bond: Bond,
  neighbours = neighboursOf(molecule),
): string[] | undefined {
  const came = new Map<string, string>([[bond.to, '']]);
  const queue = [bond.to];
  while (queue.length) {
    const id = present(queue.shift(), 'queue.shift()');
    for (const next of neighbours.get(id) ?? []) {
      if (id === bond.to && next === bond.from) {
        continue;
      }
      if (came.has(next)) {
        continue;
      }
      came.set(next, id);
      if (next === bond.from) {
        const ring: string[] = [];
        for (let at: string = next; at; at = present(came.get(at), 'came.get(at)')) {
          ring.push(at);
        }
        return ring;
      }
      queue.push(next);
    }
  }
  return undefined;
}

/** The rings of a molecule: the smallest ring of each bond that is in one, each once, smallest first. They are the
    rings a chemist counts in most molecules (a smallest set of smallest rings, where no ring is bridged). */
export function ringsOf(molecule: Molecule): string[][] {
  const neighbours = neighboursOf(molecule);
  const found = new Map<string, string[]>();
  for (const bond of molecule.bonds) {
    const ring = smallestRingOf(molecule, bond, neighbours);
    if (!ring) {
      continue;
    }
    const key = [...ring].sort(textOrder).join(' ');
    if (!found.has(key)) {
      found.set(key, ring);
    }
  }
  return [...found.values()].sort((a, b) => a.length - b.length);
}

/** How many rings a molecule has: its bonds less its atoms and plus its fragments (the cyclomatic number). */
export function ringCountOf(molecule: Molecule): number {
  const bonds = molecule.bonds.filter(bond => bond.from !== bond.to).length;
  return Math.max(0, bonds - molecule.atoms.length + fragmentsOf(molecule).length);
}

/** The degree of unsaturation of a molecule: rings and π bonds together, from its formula. */
export function unsaturationOf(molecule: Molecule): number {
  const counts = elementCounts(molecule);
  const halogens = ['F', 'Cl', 'Br', 'I'].reduce((sum, one) => sum + (counts.get(one) ?? 0), 0);
  const c = (counts.get('C') ?? 0) + (counts.get('Si') ?? 0);
  const n = (counts.get('N') ?? 0) + (counts.get('P') ?? 0);
  const h = counts.get('H') ?? 0;
  return (2 * c + 2 + n - h - halogens) / 2;
}

/** The atoms of a molecule, those of its ids, in its order. */
export const atomsOfIds = (molecule: Molecule, ids: readonly string[]): Atom[] => {
  const atoms = atomsById(molecule);
  return ids.flatMap(id => atoms.get(id) ?? []);
};
