/* SMILES, the line notation every structure editor reads and writes (Daylight's, as OpenSMILES writes it down): a
   molecule from a SMILES, so that the agent and the library of the Toolbox add a whole structure in a line (caffeine is
   Cn1cnc2c1c(=O)n(C)c(=O)n2C), and a SMILES of a molecule, which the Properties show and Copy as SMILES copies.

   What is read: the atoms of the organic subset (B C N O P S F Cl Br I and the aromatic b c n o p s), atoms in brackets
   with their isotope, element, hydrogens and charge, the bonds - = # : and the directional / and \ (as single bonds),
   branches, ring closures (1 to 9 and %10 to %99) and the dot that parts fragments. Aromatic rings are written as
   alternating single and double bonds (kekulized), as a chemist draws them. Chirality (@, @@) is read and not kept: a
   structural formula in two dimensions shows it by wedges, which are drawn by hand. What is written is a SMILES that
   reads back as the same structure, not a canonical one. */
import { isElement, valencesOf } from './elements';
import { implicitHydrogens } from './chemistry';
import { bondsOf, otherEnd, type Atom, type Bond, type Molecule } from './model';
import type { BondOrder } from './read';
import { present } from '../../../../../core/platform/present';

/* an atom as SMILES says it, before it has an id or a place */
export interface SmilesAtom {
  element: string;
  aromatic: boolean;
  charge: number;
  isotope?: number;
  /* the hydrogens a bracket atom says it has; none for an atom of the organic subset, whose follow from its valence */
  hydrogens?: number;
}
export interface SmilesBond {
  from: number;
  to: number;
  order: BondOrder;
}
export interface SmilesGraph {
  atoms: SmilesAtom[];
  bonds: SmilesBond[];
}

const ORGANIC = ['Cl', 'Br', 'B', 'C', 'N', 'O', 'P', 'S', 'F', 'I'];
const AROMATIC_ORGANIC = ['b', 'c', 'n', 'o', 'p', 's'];
const AROMATIC_BRACKET = ['se', 'as', 'te', 'b', 'c', 'n', 'o', 'p', 's'];

/** The atoms and bonds of a SMILES, kekulized; a SMILES that is not one is refused with where and why. */
export function readSmiles(smiles: string): SmilesGraph {
  const text = smiles.trim();
  if (!text) {
    throw new Error('The SMILES is empty.');
  }
  const atoms: SmilesAtom[] = [];
  const bonds: Array<SmilesBond & { said: boolean }> = [];
  const branches: number[] = [];
  const rings = new Map<number, { atom: number; order: BondOrder | undefined }>();
  let previous = -1;
  let pending: BondOrder | undefined;
  let at = 0;
  const refuse = (why: string): never => {
    throw new Error(`The SMILES "${text}" cannot be read at character ${at + 1}: ${why}`);
  };
  const join = (from: number, to: number, order: BondOrder | undefined): void => {
    const aromatic = present(atoms[from], 'atoms[from]').aromatic && present(atoms[to], 'atoms[to]').aromatic;
    bonds.push({ from, to, order: order ?? (aromatic ? 'A' : 1), said: order !== undefined });
  };
  const added = (atom: SmilesAtom): void => {
    atoms.push(atom);
    const now = atoms.length - 1;
    if (previous >= 0) {
      join(previous, now, pending);
    }
    pending = undefined;
    previous = now;
  };
  while (at < text.length) {
    const char = present(text[at], 'text[at]');
    if (char === '(') {
      if (previous < 0) {
        refuse('a branch opens before any atom.');
      }
      branches.push(previous);
      at++;
      continue;
    }
    if (char === ')') {
      if (!branches.length) {
        refuse('this ) closes no branch.');
      }
      previous = present(branches.pop(), 'branches.pop()');
      at++;
      continue;
    }
    if (char === '.') {
      previous = -1;
      pending = undefined;
      at++;
      continue;
    }
    const order: BondOrder | undefined =
      char === '-' || char === '/' || char === '\\'
        ? 1
        : char === '='
          ? 2
          : char === '#'
            ? 3
            : char === ':'
              ? 'A'
              : undefined;
    if (order !== undefined || char === '$') {
      if (char === '$') {
        refuse('quadruple bonds ($) are not drawn.');
      }
      pending = order;
      at++;
      continue;
    }
    if (/[0-9%]/.test(char)) {
      let number: number;
      if (char === '%') {
        const digits = text.slice(at + 1, at + 3);
        if (!/^\d\d$/.test(digits)) {
          refuse('% is followed by two digits.');
        }
        number = Number(digits);
        at += 3;
      } else {
        number = Number(char);
        at++;
      }
      if (previous < 0) {
        refuse('a ring closure comes before any atom.');
      }
      const open = rings.get(number);
      if (open) {
        rings.delete(number);
        join(open.atom, previous, pending ?? open.order);
      } else {
        rings.set(number, { atom: previous, order: pending });
      }
      pending = undefined;
      continue;
    }
    if (char === '[') {
      const end = text.indexOf(']', at);
      if (end < 0) {
        refuse('this [ is never closed.');
      }
      const inside = text.slice(at + 1, end);
      const found = /^(\d+)?([A-Z][a-z]?|se|as|te|[bcnops]|\*)(@@?)?(?:H(\d*))?([+-]+\d*|[+-]\d+)?(?::\d+)?$/.exec(
        inside,
      );
      if (!found) {
        refuse(`[${inside}] is no bracket atom.`);
      }
      const [, isotope, symbol, , h, charge] = present(found, 'found');
      if (symbol === '*') {
        refuse('a wildcard atom (*) stands for no element.');
      }
      const aromatic =
        AROMATIC_BRACKET.includes(present(symbol, 'symbol')) && symbol === present(symbol, 'symbol').toLowerCase();
      const element = aromatic
        ? present(present(symbol, 'symbol')[0], "present(symbol, 'symbol')[0]").toUpperCase() +
          present(symbol, 'symbol').slice(1)
        : present(symbol, 'symbol');
      if (!isElement(element)) {
        refuse(`${symbol} is no element.`);
      }
      added({
        element,
        aromatic,
        charge: chargeOf(charge),
        ...(isotope ? { isotope: Number(isotope) } : {}),
        hydrogens: h === undefined ? 0 : h === '' ? 1 : Number(h),
      });
      at = end + 1;
      continue;
    }
    const two = text.slice(at, at + 2);
    const organic = ORGANIC.find(symbol => text.startsWith(symbol, at));
    if (organic && !(organic.length === 1 && (two === 'Cl' || two === 'Br'))) {
      added({ element: organic, aromatic: false, charge: 0 });
      at += organic.length;
      continue;
    }
    if (AROMATIC_ORGANIC.includes(char)) {
      added({ element: char.toUpperCase(), aromatic: true, charge: 0 });
      at++;
      continue;
    }
    refuse(`"${char}" is no part of SMILES.`);
  }
  if (branches.length) {
    refuse('a branch is never closed.');
  }
  if (rings.size) {
    refuse(`ring ${[...rings.keys()].join(', ')} is never closed.`);
  }
  const graph = { atoms, bonds: bonds.map(({ from, to, order }) => ({ from, to, order })) };
  kekulized(graph);
  return graph;
}

/* a charge as written in brackets: +, ++, +2, -, -- */
function chargeOf(written: string | undefined): number {
  if (!written) {
    return 0;
  }
  const sign = written.startsWith('+') ? 1 : -1;
  const digits = written.replace(/[+-]/g, '');
  return sign * (digits ? Number(digits) : written.length);
}

/* Gives the aromatic bonds of a graph single and double orders, so that each aromatic atom that needs a double bond
   (an aromatic carbon, the nitrogen of pyridine) has one, by a matching over those atoms; where no such orders exist,
   the bonds stay aromatic. */
function kekulized(graph: SmilesGraph): void {
  const aromaticBonds = graph.bonds.map((bond, at) => ({ bond, at })).filter(one => one.bond.order === 'A');
  if (!aromaticBonds.length) {
    return;
  }
  const needs = (index: number): boolean => {
    const atom = present(graph.atoms[index], 'graph.atoms[index]');
    if (!atom.aromatic) {
      return false;
    }
    let others = 0;
    let aromatic = 0;
    for (const bond of graph.bonds) {
      if (bond.from !== index && bond.to !== index) {
        continue;
      }
      if (bond.order === 'A') {
        aromatic++;
      } else {
        others += bond.order;
      }
    }
    const valence = valencesOf(atom.element, atom.charge)[0] ?? 0;
    return valence - others - aromatic - (atom.hydrogens ?? 0) >= 1;
  };
  const wanting = new Set(graph.atoms.map((_, at) => at).filter(needs));
  const edges = new Map<number, Array<{ other: number; bond: number }>>();
  for (const { bond, at } of aromaticBonds) {
    if (!wanting.has(bond.from) || !wanting.has(bond.to)) {
      continue;
    }
    edges.set(bond.from, [...(edges.get(bond.from) ?? []), { other: bond.to, bond: at }]);
    edges.set(bond.to, [...(edges.get(bond.to) ?? []), { other: bond.from, bond: at }]);
  }
  const mate = new Map<number, { other: number; bond: number }>();
  const augment = (atom: number, seen: Set<number>): boolean => {
    for (const edge of edges.get(atom) ?? []) {
      if (seen.has(edge.other)) {
        continue;
      }
      seen.add(edge.other);
      const taken = mate.get(edge.other);
      if (!taken || augment(taken.other, seen)) {
        mate.set(atom, edge);
        mate.set(edge.other, { other: atom, bond: edge.bond });
        return true;
      }
    }
    return false;
  };
  for (const atom of wanting) {
    if (!mate.has(atom)) {
      augment(atom, new Set([atom]));
    }
  }
  if ([...wanting].some(atom => !mate.has(atom))) {
    return;
  }
  const doubles = new Set([...mate.values()].map(edge => edge.bond));
  for (const { at } of aromaticBonds) {
    present(graph.bonds[at], 'graph.bonds[at]').order = doubles.has(at) ? 2 : 1;
  }
}

/* the elements of the organic subset, which SMILES writes without brackets where their hydrogens follow from their
   lowest valence that fits */
const SUBSET = new Set(['B', 'C', 'N', 'O', 'P', 'S', 'F', 'Cl', 'Br', 'I']);

/* an atom as SMILES writes it */
function atomSmiles(molecule: Molecule, atom: Atom): string {
  const hydrogens = implicitHydrogens(molecule, atom);
  const plain = { ...atom, hydrogens: undefined };
  const bare =
    SUBSET.has(atom.element) &&
    !atom.charge &&
    !atom.isotope &&
    !atom.radical &&
    implicitHydrogens(molecule, plain) === hydrogens;
  if (bare) {
    return atom.element;
  }
  const charge = atom.charge
    ? `${atom.charge > 0 ? '+' : '-'}${Math.abs(atom.charge) > 1 ? Math.abs(atom.charge) : ''}`
    : '';
  return `[${atom.isotope ?? ''}${atom.element || '*'}${hydrogens ? `H${hydrogens > 1 ? hydrogens : ''}` : ''}${charge}]`;
}
const BOND_SMILES = (order: BondOrder): string => (order === 2 ? '=' : order === 3 ? '#' : order === 'A' ? ':' : '');

/** A SMILES of a molecule, or of some of its atoms: each fragment from its first atom on, parted by dots. It reads back
    as the same structure; it is not the canonical one. */
export function smilesOf(molecule: Molecule, only?: ReadonlySet<string>): string {
  const atoms = molecule.atoms.filter(atom => !only || only.has(atom.id));
  const ids = new Set(atoms.map(atom => atom.id));
  const byId = new Map(atoms.map(atom => [atom.id, atom]));
  const bondsAt = new Map<string, Bond[]>(
    atoms.map(atom => [atom.id, bondsOf(molecule, atom.id).filter(bond => ids.has(otherEnd(bond, atom.id)))]),
  );
  const visited = new Set<string>();
  const usedBonds = new Set<Bond>();
  /* the ring closures: the bonds that close a ring as the walk meets them, numbered as it goes */
  const closures = new Map<Bond, number>();
  const opened = new Map<string, Array<{ bond: Bond; number: number }>>();
  const free: number[] = [];
  let next = 1;
  const take = (): number =>
    free.length ? present(free.sort((a, b) => a - b).shift(), 'free.sort((a, b) => a - b).shift()') : next++;
  /* first a walk that finds which bonds close rings */
  const order: string[] = [];
  const walk = (id: string, from?: Bond): void => {
    visited.add(id);
    order.push(id);
    for (const bond of present(bondsAt.get(id), 'bondsAt.get(id)')) {
      if (bond === from || usedBonds.has(bond)) {
        continue;
      }
      usedBonds.add(bond);
      const other = otherEnd(bond, id);
      if (visited.has(other)) {
        closures.set(bond, 0);
      } else {
        walk(other, bond);
      }
    }
  };
  const parts: string[] = [];
  const written = new Set<string>();
  const write = (id: string, from?: Bond): string => {
    written.add(id);
    let text = atomSmiles(molecule, present(byId.get(id), 'byId.get(id)'));
    /* the rings it closes and opens */
    for (const bond of present(bondsAt.get(id), 'bondsAt.get(id)')) {
      if (!closures.has(bond)) {
        continue;
      }
      const other = otherEnd(bond, id);
      if (written.has(other) && opened.get(other)?.some(one => one.bond === bond)) {
        const open = present(
          present(opened.get(other), 'opened.get(other)').find(one => one.bond === bond),
          "present(opened.get(other), 'opened.get(other)').find(one ...",
        );
        text += BOND_SMILES(bond.order) + (open.number > 9 ? `%${open.number}` : open.number);
        free.push(open.number);
      } else if (!written.has(other)) {
        const number = take();
        opened.set(id, [...(opened.get(id) ?? []), { bond, number }]);
        text += BOND_SMILES(bond.order) + (number > 9 ? `%${number}` : number);
      }
    }
    const children = present(bondsAt.get(id), 'bondsAt .get(id)').filter(
      bond => bond !== from && !closures.has(bond) && !written.has(otherEnd(bond, id)),
    );
    children.forEach((bond, at) => {
      const branch = BOND_SMILES(bond.order) + write(otherEnd(bond, id), bond);
      text += at < children.length - 1 ? `(${branch})` : branch;
    });
    return text;
  };
  for (const atom of atoms) {
    if (visited.has(atom.id)) {
      continue;
    }
    walk(atom.id);
    parts.push(write(atom.id));
  }
  return parts.join('.');
}
