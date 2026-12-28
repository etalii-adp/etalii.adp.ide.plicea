/* What the agent is told of a formula, and how it names a molecule, an atom and a bond. */
import type { BondOrder } from '../../format/read';
import { present } from '../../../../../../core/platform/present';
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import { type Bond, type Molecule, type Structure, atomIn, bondsOf, otherEnd, structureOf } from '../../format/model';
import { namedIn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { readCml } from '../../format/read-cml';
import {
  chargeText,
  exactMassOf,
  formulaOf,
  implicitHydrogens,
  molarMassOf,
  ringCountOf,
  unsaturationOf,
} from '../../format/chemistry';
import { smilesOf } from '../../format/smiles';
import { findingsOf } from '../../format/findings';
import { edited } from '../../client/shared';
import { atomKey, bondKey, partsOf } from '../../format/edit/parts';

export type Doc = string;
type Args = Readonly<Record<string, unknown>>;

export const ORDERS = ['single', 'double', 'triple', 'aromatic'] as const;
export const ORDER_OF: Readonly<Record<(typeof ORDERS)[number], BondOrder>> = {
  single: 1,
  double: 2,
  triple: 3,
  aromatic: 'A',
};
export const ORDER_NAME = (order: BondOrder): string =>
  order === 'A' ? 'aromatic' : present(ORDERS[order - 1], 'ORDERS[order - 1]');
export const STEREOS = ['none', 'wedge', 'hash'] as const;
export const RADICALS = ['none', 'doublet', 'singlet', 'triplet'] as const;
export const RADICAL_OF: Readonly<Record<(typeof RADICALS)[number], number | undefined>> = {
  none: undefined,
  doublet: 2,
  singlet: 1,
  triplet: 3,
};

/* the parameters several functions share */
export const MOLECULE: AgentParameter = {
  type: 'string',
  description: 'A molecule, by its id or by its title as read_structure lists them.',
};
export const ATOM: AgentParameter = { type: 'string', description: 'An atom, by its id as read_structure lists it.' };
export const ATOMS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  maxItems: 500,
  description: 'Atoms, by their ids as read_structure lists them.',
};
export const ORDER: AgentParameter = { type: 'string', enum: [...ORDERS], description: 'The order of the bond.' };
export const STEREO: AgentParameter = {
  type: 'string',
  enum: [...STEREOS],
  description:
    'A wedge (towards the viewer) or a hash (away from it), narrow at the first atom; none for a plain bond.',
};
export const ELEMENT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 3,
  description: 'An element by its symbol, as C, N, O, Cl or Br.',
};
export const SMILES: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 2000,
  description:
    'SMILES: atoms as C, N, O, c for aromatic, [NH4+] in brackets; bonds - = # :; branches in parentheses; rings by digits (c1ccccc1).',
};
export const PLACE = {
  x: {
    type: 'number',
    description: 'Where to put it across, in ångströms (a bond is 1.5 long); beside what there is where not given.',
  },
  y: { type: 'number', description: 'Where to put it up, in ångströms, growing upwards.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;

/* the molecule a parameter names, by its id or title */
export function moleculeNamed(structure: Structure, named: string): Molecule {
  const at = namedIn(
    structure.molecules,
    named,
    'molecule',
    one => one.id,
    one => one.title ?? '',
  );
  return present(structure.molecules[at], 'structure.molecules[at]');
}
/* the key of an atom a parameter names */
export function atomNamed(structure: Structure, id: string): string {
  const found = atomIn(structure, id);
  if (!found) {
    throw new Error(`No atom has the id "${id}". read_structure lists the atoms of each molecule.`);
  }
  return atomKey(found.molecule.id, found.atom.id);
}
/* the key of a bond: by its id, or by the two atoms it joins */
export function bondNamed(structure: Structure, args: Args): string {
  const id = textArg(args, 'bond', true);
  if (id) {
    for (const molecule of structure.molecules) {
      if (molecule.bonds.some(bond => bond.id === id)) {
        return bondKey(molecule.id, id);
      }
    }
    throw new Error(`No bond has the id "${id}". read_structure lists the bonds of each molecule.`);
  }
  const from = textArg(args, 'from', true);
  const to = textArg(args, 'to', true);
  if (!from || !to) {
    throw new Error('Name the bond by its id (bond), or by the two atoms it joins (from and to).');
  }
  const found = atomIn(structure, from);
  const bond = found?.molecule.bonds.find(
    one => (one.from === from && one.to === to) || (one.from === to && one.to === from),
  );
  if (!found || !bond) {
    throw new Error(`No bond joins the atoms "${from}" and "${to}".`);
  }
  return bondKey(found.molecule.id, bond.id);
}
/* An argument of the agent that is one of a few words. */
export function choiceArg<T extends string>(args: Args, name: string, among: readonly T[]): T | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (among as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new Error(`${name} is one of ${among.join(', ')}.`);
}
/* An argument of the agent that is yes or no. */
export function booleanArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}
/* An argument of the agent that is a whole number. */
export function wholeArg(args: Args, name: string, least: number, most: number): number | undefined {
  const value = numberArg(args, name);
  if (value === undefined) {
    return undefined;
  }
  if (!Number.isInteger(value) || value < least || value > most) {
    throw new Error(`${name} is a whole number from ${least} to ${most}.`);
  }
  return value;
}
/* An argument of the agent that says a place on the canvas. */
export function placeArg(args: Args): { x: number; y: number } | undefined {
  const x = numberArg(args, 'x');
  const y = numberArg(args, 'y');
  if (x === undefined && y === undefined) {
    return undefined;
  }
  if (x === undefined || y === undefined) {
    throw new Error('Give both x and y, or neither.');
  }
  return { x, y };
}

/* a bond in words: its id, its atoms joined by its sign, and its stereo */
const SIGN: Readonly<Record<string, string>> = { '1': '-', '2': '=', '3': '#', A: ':' };
export const bondSaid = (bond: Bond): string =>
  `${bond.id}: ${bond.from}${SIGN[String(bond.order)]}${bond.to}${bond.stereo === 'W' ? ' (wedge)' : bond.stereo === 'H' ? ' (hash)' : ''}`;

/** The structure in words: each molecule with what a chemist reads from it, its atoms and its bonds by their ids. */
export function describe(doc: Doc): string {
  const document = readCml(doc);
  if (document.fault) {
    return `The file is not well-formed XML: ${document.fault.message} (line ${document.fault.line}). Change it as text first.`;
  }
  const structure = structureOf(document);
  if (!structure.molecules.length) {
    return 'The structural formula has no molecules yet.';
  }
  const lines: string[] = [`${structure.molecules.length} molecule${structure.molecules.length === 1 ? '' : 's'}.`];
  for (const molecule of structure.molecules) {
    lines.push(
      '',
      `Molecule ${molecule.id}${molecule.title ? ` "${molecule.title}"` : ''}: ${formulaOf(molecule)}, ${molarMassOf(molecule).toFixed(2)} g/mol (exact ${exactMassOf(molecule).toFixed(4)}), ${molecule.atoms.length} atoms, ${molecule.bonds.length} bonds, ${ringCountOf(molecule)} rings, degree of unsaturation ${unsaturationOf(molecule)}.`,
      `  SMILES: ${smilesOf(molecule)}`,
      `  Atoms (id element, hydrogens carried, charge, neighbours): ${molecule.atoms
        .map(atom => {
          const h = atom.element === 'H' ? 0 : implicitHydrogens(molecule, atom);
          const around = bondsOf(molecule, atom.id).map(bond => otherEnd(bond, atom.id));
          return `${atom.id} ${atom.isotope ?? ''}${atom.element}${h ? `H${h > 1 ? h : ''}` : ''}${chargeText(atom.charge)}${atom.radical ? ' radical' : ''} [${around.join(' ')}] at (${atom.x.toFixed(2)}, ${atom.y.toFixed(2)})`;
        })
        .join('; ')}`,
      `  Bonds: ${molecule.bonds.map(bondSaid).join('; ') || 'none'}`,
    );
  }
  const findings = findingsOf(document);
  if (findings.length) {
    lines.push(
      '',
      'Problems:',
      ...findings.map(finding => `- ${finding.severity}: ${finding.message} (line ${finding.line})`),
    );
  }
  return lines.join('\n');
}

/* the text after a change, and what is said of it: what it made, and what is wrong now */
export function changed(doc: Doc, label: string, operation: (structure: Structure) => string): AgentDone<Doc> {
  const done = edited(doc, operation);
  const problems = findingsOf(readCml(done.text)).filter(
    finding => finding.severity === 'error' || finding.message.includes('takes at most'),
  );
  const said = problems.length
    ? `${done.made} Problems now: ${problems.map(finding => finding.message).join(' ')}`
    : done.made;
  return { said, document: done.text, label };
}
/* what a molecule's key says of it */
export function moleculeSaid(structure: Structure, key: string): string {
  const parts = partsOf(key);
  const molecule = structure.molecules.find(one => one.id === parts?.molecule);
  return molecule
    ? `molecule ${molecule.id}${molecule.title ? ` "${molecule.title}"` : ''} (${formulaOf(molecule)}; atoms ${molecule.atoms.map(atom => `${atom.id} ${atom.element}`).join(', ')})`
    : 'nothing';
}
export const idsOfKeys = (keys: readonly string[]): string => keys.map(key => partsOf(key)?.id ?? key).join(', ');

/* a place to the right of every atom, at the height of the first */
export function besideAll(structure: Structure): { x: number; y: number } {
  const atoms = structure.molecules.flatMap(one => one.atoms);
  if (!atoms.length) {
    return { x: 0, y: 0 };
  }
  return { x: Math.max(...atoms.map(atom => atom.x)) + 4, y: present(atoms[0], 'atoms[0]').y };
}
