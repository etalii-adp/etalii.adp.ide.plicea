/* What a structural formula offers the agent a person set (src/core/platform/service/agent.ts): its molecules in words,
   each with its formula, masses, SMILES, atoms and bonds by their ids, and the functions that change it as the Toolbox,
   the Properties and the context menu of the designer do, through the same operations (format/edit.ts): a whole
   molecule from its SMILES, laid out as a chemist draws it, which is how the agent draws most; an atom, a bond, a ring
   or a group added where it is asked; atoms and bonds changed and taken away; molecules cleaned up, flipped, turned and
   moved. Every parameter is of its own type: an atom and a bond by their id, a molecule by its id or its title, an
   order and a stereo by their names, a charge and a size as whole numbers. Each change answers what it made, by its
   ids, and what is wrong afterwards. Nothing here reads a disk. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  namedIn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import {
  exactMassOf,
  formulaOf,
  implicitHydrogens,
  molarMassOf,
  ringCountOf,
  unsaturationOf,
  chargeText,
} from '../../format/chemistry';
import {
  addAtom,
  addGroup,
  addRing,
  addSmilesMolecule,
  atomKey,
  bondAtoms,
  bondKey,
  cleanUp,
  elementArg,
  flipParts,
  hideHydrogens,
  moleculeKey,
  moveParts,
  partsOf,
  removeParts,
  rotateParts,
  setCharge,
  setElement,
  setStereo,
  showHydrogens,
  sprout,
} from '../../format/edit';
import { findingsOf } from '../../format/findings';
import { atomIn, bondsOf, otherEnd, structureOf, type Bond, type Molecule, type Structure } from '../../format/model';
import { readCml, type BondOrder } from '../../format/read';
import { smilesOf } from '../../format/smiles';
import { edited } from '../../client/shared';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

const ORDERS = ['single', 'double', 'triple', 'aromatic'] as const;
const ORDER_OF: Readonly<Record<(typeof ORDERS)[number], BondOrder>> = {
  single: 1,
  double: 2,
  triple: 3,
  aromatic: 'A',
};
const ORDER_NAME = (order: BondOrder): string =>
  order === 'A' ? 'aromatic' : present(ORDERS[order - 1], 'ORDERS[order - 1]');
const STEREOS = ['none', 'wedge', 'hash'] as const;
const RADICALS = ['none', 'doublet', 'singlet', 'triplet'] as const;
const RADICAL_OF: Readonly<Record<(typeof RADICALS)[number], number | undefined>> = {
  none: undefined,
  doublet: 2,
  singlet: 1,
  triplet: 3,
};

/* the parameters several functions share */
const MOLECULE: AgentParameter = {
  type: 'string',
  description: 'A molecule, by its id or by its title as read_structure lists them.',
};
const ATOM: AgentParameter = { type: 'string', description: 'An atom, by its id as read_structure lists it.' };
const ATOMS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  maxItems: 500,
  description: 'Atoms, by their ids as read_structure lists them.',
};
const ORDER: AgentParameter = { type: 'string', enum: [...ORDERS], description: 'The order of the bond.' };
const STEREO: AgentParameter = {
  type: 'string',
  enum: [...STEREOS],
  description:
    'A wedge (towards the viewer) or a hash (away from it), narrow at the first atom; none for a plain bond.',
};
const ELEMENT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 3,
  description: 'An element by its symbol, as C, N, O, Cl or Br.',
};
const SMILES: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 2000,
  description:
    'SMILES: atoms as C, N, O, c for aromatic, [NH4+] in brackets; bonds - = # :; branches in parentheses; rings by digits (c1ccccc1).',
};
const PLACE = {
  x: {
    type: 'number',
    description: 'Where to put it across, in ångströms (a bond is 1.5 long); beside what there is where not given.',
  },
  y: { type: 'number', description: 'Where to put it up, in ångströms, growing upwards.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;

/* the molecule a parameter names, by its id or title */
function moleculeNamed(structure: Structure, named: string): Molecule {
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
function atomNamed(structure: Structure, id: string): string {
  const found = atomIn(structure, id);
  if (!found) {
    throw new Error(`No atom has the id "${id}". read_structure lists the atoms of each molecule.`);
  }
  return atomKey(found.molecule.id, found.atom.id);
}
/* the key of a bond: by its id, or by the two atoms it joins */
function bondNamed(structure: Structure, args: Args): string {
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
function choiceArg<T extends string>(args: Args, name: string, among: readonly T[]): T | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (among as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new Error(`${name} is one of ${among.join(', ')}.`);
}
function booleanArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}
function wholeArg(args: Args, name: string, least: number, most: number): number | undefined {
  const value = numberArg(args, name);
  if (value === undefined) {
    return undefined;
  }
  if (!Number.isInteger(value) || value < least || value > most) {
    throw new Error(`${name} is a whole number from ${least} to ${most}.`);
  }
  return value;
}
function placeArg(args: Args): { x: number; y: number } | undefined {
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
const bondSaid = (bond: Bond): string =>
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
function changed(doc: Doc, label: string, operation: (structure: Structure) => string): AgentDone<Doc> {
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
function moleculeSaid(structure: Structure, key: string): string {
  const parts = partsOf(key);
  const molecule = structure.molecules.find(one => one.id === parts?.molecule);
  return molecule
    ? `molecule ${molecule.id}${molecule.title ? ` "${molecule.title}"` : ''} (${formulaOf(molecule)}; atoms ${molecule.atoms.map(atom => `${atom.id} ${atom.element}`).join(', ')})`
    : 'nothing';
}
const idsOfKeys = (keys: readonly string[]): string => keys.map(key => partsOf(key)?.id ?? key).join(', ');

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_structure',
    'Reads the structural formula: every molecule with its formula, masses, SMILES, atoms and bonds by their ids, and what is wrong.',
    {},
    [],
    doc => ({
      said: describe(doc),
    }),
  ),
  fn(
    'add_molecule',
    'Adds a whole molecule from its SMILES, laid out as a chemist draws it, with a title.',
    {
      smiles: SMILES,
      title: { type: 'string', maxLength: 200, description: 'Its title, as the name of the compound.' },
      ...PLACE,
    },
    ['smiles'],
    (doc, args) => {
      const smiles = textArg(args, 'smiles');
      const title = textArg(args, 'title', true) || undefined;
      const at = placeArg(args);
      return changed(doc, 'Add molecule', structure => {
        const key = addSmilesMolecule(structure, smiles, title, at);
        return `Added the ${moleculeSaid(structure, key)}.`;
      });
    },
  ),
  fn(
    'add_atom',
    'Adds an atom: bonded to an atom it names, in the direction with the most room, or alone at a place.',
    {
      element: ELEMENT,
      bonded_to: { type: 'string', description: 'The atom it is bonded to, by its id; none for an atom alone.' },
      order: ORDER,
      molecule: { type: 'string', description: 'For an atom alone: the molecule it is part of, by its id or title.' },
      ...PLACE,
    },
    ['element'],
    (doc, args) => {
      const element = elementArg(textArg(args, 'element'));
      const to = textArg(args, 'bonded_to', true);
      const order = ORDER_OF[choiceArg(args, 'order', ORDERS) ?? 'single'];
      const at = placeArg(args);
      const named = textArg(args, 'molecule', true);
      return changed(doc, 'Add atom', structure => {
        if (to) {
          const from = present(partsOf(atomNamed(structure, to)), 'partsOf(atomNamed(structure, to))');
          const made = sprout(structure, from.molecule, from.id, element, order);
          return `Added the atom ${present(partsOf(made), 'partsOf(made)').id} (${element}), bonded to ${to}.`;
        }
        const molecule = named ? moleculeNamed(structure, named).id : undefined;
        const place = at ?? besideAll(structure);
        const made = addAtom(structure, element, place, molecule);
        return `Added the atom ${present(partsOf(made), 'partsOf(made)').id} (${element}) in the molecule ${present(partsOf(made), 'partsOf(made)').molecule}.`;
      });
    },
  ),
  fn(
    'add_bond',
    'Adds a bond between two atoms, or gives the bond between them this order; atoms of two molecules make one molecule.',
    { from: ATOM, to: ATOM, order: ORDER, stereo: STEREO },
    ['from', 'to'],
    (doc, args) => {
      const from = textArg(args, 'from');
      const to = textArg(args, 'to');
      const order = ORDER_OF[choiceArg(args, 'order', ORDERS) ?? 'single'];
      const stereo = choiceArg(args, 'stereo', STEREOS);
      return changed(doc, 'Add bond', structure => {
        const key = bondAtoms(
          structure,
          atomNamed(structure, from),
          atomNamed(structure, to),
          order,
          stereo === undefined ? undefined : stereo === 'wedge' ? 'W' : stereo === 'hash' ? 'H' : '',
        );
        return `The bond ${present(partsOf(key), 'partsOf(key)').id} joins ${from} and ${to} (${ORDER_NAME(order)}).`;
      });
    },
  ),
  fn(
    'change_atom',
    'Changes an atom: its element, charge, isotope, the hydrogens it carries, or its radical.',
    {
      atom: ATOM,
      element: ELEMENT,
      charge: { type: 'integer', minimum: -8, maximum: 8, description: 'Its charge; 0 for none.' },
      isotope: {
        type: 'integer',
        minimum: 0,
        maximum: 300,
        description: 'Its mass number; 0 for the natural mixture.',
      },
      hydrogens: {
        type: 'integer',
        minimum: -1,
        maximum: 8,
        description: 'How many hydrogens it carries; -1 to have them follow from its valence again.',
      },
      radical: {
        type: 'string',
        enum: [...RADICALS],
        description: 'A radical (doublet), a carbene (singlet or triplet), or none.',
      },
    },
    ['atom'],
    (doc, args) => {
      const id = textArg(args, 'atom');
      const element = args.element === undefined ? undefined : elementArg(textArg(args, 'element'));
      const charge = wholeArg(args, 'charge', -8, 8);
      const isotope = wholeArg(args, 'isotope', 0, 300);
      const hydrogens = wholeArg(args, 'hydrogens', -1, 8);
      const radical = choiceArg(args, 'radical', RADICALS);
      return changed(doc, 'Change atom', structure => {
        const found = atomIn(structure, id);
        if (!found) {
          throw new Error(`No atom has the id "${id}".`);
        }
        const { atom } = found;
        if (element) {
          setElement(atom, element);
        }
        if (charge !== undefined) {
          setCharge(atom, charge);
        }
        if (isotope !== undefined) {
          if (isotope) {
            atom.isotope = isotope;
          } else {
            delete atom.isotope;
          }
        }
        if (hydrogens !== undefined) {
          if (hydrogens < 0) {
            delete atom.hydrogens;
          } else {
            atom.hydrogens = hydrogens;
          }
        }
        if (radical !== undefined) {
          const multiplicity = RADICAL_OF[radical];
          if (multiplicity) {
            atom.radical = multiplicity;
          } else {
            delete atom.radical;
          }
        }
        return `The atom ${id} is ${atom.isotope ?? ''}${atom.element}${chargeText(atom.charge)} and carries ${implicitHydrogens(found.molecule, atom)} hydrogens.`;
      });
    },
  ),
  fn(
    'change_bond',
    'Changes a bond, named by its id or by its two atoms: its order, its wedge or hash, or which way round it is.',
    {
      bond: { type: 'string', description: 'The bond by its id; or give from and to.' },
      from: { type: 'string', description: 'One atom of the bond, by its id, where bond is not given.' },
      to: { type: 'string', description: 'The other atom of the bond, by its id.' },
      order: ORDER,
      stereo: STEREO,
      turn_round: {
        type: 'boolean',
        description: 'true to swap its two atoms, as a wedge then starts at the other one.',
      },
    },
    [],
    (doc, args) => {
      const order = choiceArg(args, 'order', ORDERS);
      const stereo = choiceArg(args, 'stereo', STEREOS);
      const turn = booleanArg(args, 'turn_round');
      return changed(doc, 'Change bond', structure => {
        const key = bondNamed(structure, args);
        const parts = present(partsOf(key), 'partsOf(key)');
        const molecule = present(
          structure.molecules.find(one => one.id === parts.molecule),
          'structure.molecules.find(one => one.id === parts.molecule)',
        );
        const bond = present(
          molecule.bonds.find(one => one.id === parts.id),
          'molecule.bonds.find(one => one.id === parts.id)',
        );
        if (order) {
          bond.order = ORDER_OF[order];
          if (bond.order !== 1) {
            delete bond.stereo;
          }
        }
        if (stereo) {
          setStereo(bond, stereo === 'none' ? undefined : stereo === 'wedge' ? 'W' : 'H');
        }
        if (turn) {
          [bond.from, bond.to] = [bond.to, bond.from];
        }
        return `The bond ${bondSaid(bond)} is ${ORDER_NAME(bond.order)}.`;
      });
    },
  ),
  fn(
    'add_ring',
    'Adds a ring: fused on a bond, on an atom (by a new bond, or sharing the atom with spiro), or alone.',
    {
      size: { type: 'integer', minimum: 3, maximum: 12, description: 'How many atoms the ring has.' },
      aromatic: {
        type: 'boolean',
        description: 'true for single and double bonds in turn, as benzene (an even size).',
      },
      on_bond: { type: 'string', description: 'The bond to fuse it on, by its id.' },
      on_atom: { type: 'string', description: 'The atom to add it on, by its id.' },
      spiro: { type: 'boolean', description: 'With on_atom: true to share that atom rather than bond the ring to it.' },
      molecule: { type: 'string', description: 'For a ring alone: the molecule it is part of, by its id or title.' },
      ...PLACE,
    },
    ['size'],
    (doc, args) => {
      const size = present(wholeArg(args, 'size', 3, 12), "wholeArg(args, 'size', 3, 12)");
      const aromatic = booleanArg(args, 'aromatic') ?? false;
      const onBond = textArg(args, 'on_bond', true);
      const onAtom = textArg(args, 'on_atom', true);
      const spiro = booleanArg(args, 'spiro') ?? false;
      const named = textArg(args, 'molecule', true);
      const at = placeArg(args);
      return changed(doc, 'Add ring', structure => {
        const keys = onBond
          ? addRing(structure, size, aromatic, { bond: bondNamed(structure, { bond: onBond }) })
          : onAtom
            ? addRing(structure, size, aromatic, { atom: atomNamed(structure, onAtom), spiro })
            : addRing(structure, size, aromatic, {
                at: at ?? besideAll(structure),
                ...(named ? { molecule: moleculeNamed(structure, named).id } : {}),
              });
        return `Added a ring of ${size}${aromatic ? ', aromatic,' : ''} with the atoms ${idsOfKeys(keys)}.`;
      });
    },
  ),
  fn(
    'add_group',
    'Adds a group from its SMILES, its first atom bonded to an atom it names (methyl C, hydroxyl O, carboxyl C(=O)O, phenyl c1ccccc1, nitro [N+](=O)[O-]).',
    { smiles: SMILES, atom: { type: 'string', description: 'The atom it is bonded to, by its id.' }, order: ORDER },
    ['smiles', 'atom'],
    (doc, args) => {
      const smiles = textArg(args, 'smiles');
      const atom = textArg(args, 'atom');
      const order = ORDER_OF[choiceArg(args, 'order', ORDERS) ?? 'single'];
      return changed(doc, 'Add group', structure => {
        const keys = addGroup(structure, smiles, { atom: atomNamed(structure, atom), order });
        return `Added ${smiles} on ${atom}: the atoms ${idsOfKeys(keys)}.`;
      });
    },
  ),
  fn(
    'remove',
    'Takes atoms (with their bonds), bonds or whole molecules away.',
    {
      atoms: ATOMS,
      bonds: { type: 'array', items: { type: 'string' }, maxItems: 500, description: 'Bonds, by their ids.' },
      molecules: {
        type: 'array',
        items: { type: 'string' },
        maxItems: 100,
        description: 'Molecules, by their ids or titles.',
      },
    },
    [],
    (doc, args) => {
      const atoms = textsArg(args, 'atoms');
      const bonds = textsArg(args, 'bonds');
      const molecules = textsArg(args, 'molecules');
      if (!atoms.length && !bonds.length && !molecules.length) {
        throw new Error('Name the atoms, bonds or molecules to take away.');
      }
      return changed(doc, 'Remove', structure => {
        const keys = [
          ...atoms.map(id => atomNamed(structure, id)),
          ...bonds.map(id => bondNamed(structure, { bond: id })),
          ...molecules.map(named => moleculeKey(moleculeNamed(structure, named).id)),
        ];
        removeParts(structure, keys);
        return `Took away ${[atoms.length && `${atoms.length} atoms`, bonds.length && `${bonds.length} bonds`, molecules.length && `${molecules.length} molecules`].filter(Boolean).join(', ')}.`;
      });
    },
  ),
  fn(
    'arrange',
    'Lays out a molecule anew (clean_up), flips, turns or moves it, or some of its atoms.',
    {
      molecule: MOLECULE,
      how: {
        type: 'string',
        enum: ['clean_up', 'flip_horizontal', 'flip_vertical', 'rotate', 'move'],
        description:
          'clean_up lays the molecule out anew; flip mirrors it; rotate turns it by degrees; move shifts it by dx and dy.',
      },
      atoms: {
        ...ATOMS,
        description: 'Only these atoms, by their ids, rather than the whole molecule (not for clean_up).',
      },
      degrees: { type: 'number', minimum: -360, maximum: 360, description: 'For rotate: degrees, counterclockwise.' },
      dx: { type: 'number', description: 'For move: across, in ångströms.' },
      dy: { type: 'number', description: 'For move: up, in ångströms.' },
    },
    ['molecule', 'how'],
    (doc, args) => {
      const named = textArg(args, 'molecule');
      const how = present(
        choiceArg(args, 'how', ['clean_up', 'flip_horizontal', 'flip_vertical', 'rotate', 'move'] as const),
        "choiceArg(args, 'how', ['clean_up', 'flip_horizontal', 'f...",
      );
      const atoms = textsArg(args, 'atoms');
      const degrees = numberArg(args, 'degrees');
      const dx = numberArg(args, 'dx') ?? 0;
      const dy = numberArg(args, 'dy') ?? 0;
      if (how === 'rotate' && degrees === undefined) {
        throw new Error('rotate needs degrees.');
      }
      return changed(doc, 'Arrange molecule', structure => {
        const molecule = moleculeNamed(structure, named);
        const keys = atoms.length ? atoms.map(id => atomNamed(structure, id)) : [moleculeKey(molecule.id)];
        if (how === 'clean_up') {
          cleanUp(structure, molecule.id);
        } else if (how === 'flip_horizontal' || how === 'flip_vertical') {
          flipParts(structure, keys, how === 'flip_horizontal');
        } else if (how === 'rotate') {
          rotateParts(structure, keys, present(degrees, 'degrees'));
        } else {
          moveParts(structure, keys, dx, dy);
        }
        return `Done: ${how.replace('_', ' ')} of the molecule ${molecule.id}.`;
      });
    },
  ),
  fn(
    'set_hydrogens_drawn',
    'Draws the hydrogens of atoms as atoms of their own, or folds drawn hydrogens back into their atoms.',
    {
      drawn: { type: 'boolean', description: 'true to draw them as atoms, false to fold them in.' },
      molecule: MOLECULE,
      atoms: { ...ATOMS, description: 'Only these atoms, by their ids, rather than the whole molecule.' },
    },
    ['drawn', 'molecule'],
    (doc, args) => {
      const drawn = present(booleanArg(args, 'drawn'), "booleanArg(args, 'drawn')");
      if (drawn === undefined) {
        throw new Error('drawn is true or false.');
      }
      const named = textArg(args, 'molecule');
      const atoms = textsArg(args, 'atoms');
      return changed(doc, drawn ? 'Draw hydrogens' : 'Fold in hydrogens', structure => {
        const molecule = moleculeNamed(structure, named);
        const keys = atoms.length ? atoms.map(id => atomNamed(structure, id)) : [moleculeKey(molecule.id)];
        if (drawn) {
          const made = showHydrogens(structure, keys);
          return `Drew ${made.length} hydrogens: ${idsOfKeys(made)}.`;
        }
        hideHydrogens(structure, keys);
        return 'Folded the drawn hydrogens into their atoms.';
      });
    },
  ),
  fn(
    'set_title',
    'Gives a molecule a title, as the name of the compound; an empty title takes it away.',
    { molecule: MOLECULE, title: { type: 'string', maxLength: 200, description: 'The title; empty for none.' } },
    ['molecule', 'title'],
    (doc, args) => {
      const named = textArg(args, 'molecule');
      const title = typeof args.title === 'string' ? args.title.trim() : '';
      if (typeof args.title !== 'string') {
        throw new Error('title is a text.');
      }
      return changed(doc, 'Set title', structure => {
        const molecule = moleculeNamed(structure, named);
        if (title) {
          molecule.title = title;
        } else {
          delete molecule.title;
        }
        return title
          ? `The molecule ${molecule.id} is titled "${title}".`
          : `The molecule ${molecule.id} has no title.`;
      });
    },
  ),
];

/* a place to the right of every atom, at the height of the first */
function besideAll(structure: Structure): { x: number; y: number } {
  const atoms = structure.molecules.flatMap(one => one.atoms);
  if (!atoms.length) {
    return { x: 0, y: 0 };
  }
  return { x: Math.max(...atoms.map(atom => atom.x)) + 4, y: present(atoms[0], 'atoms[0]').y };
}

export const agent: AgentForm<Doc> = {
  name: 'chemistry',
  about:
    'A structural formula is a file of the Chemical Markup Language (CML) with molecules of atoms and bonds, which the designer draws as skeletal formulas. Read it with read_structure first. Draw a whole compound with add_molecule from its SMILES, which lays it out as a chemist would; use add_atom, add_bond, add_ring and add_group to build on it, and change_atom, change_bond, remove and arrange to change it. Atoms and bonds are named by their ids as read_structure lists them, a molecule by its id or title. Places are in ångströms, y upwards; a bond is 1.5 long. Hydrogens on carbon and the other atoms follow from their valence and are not drawn unless asked.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};
