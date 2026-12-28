/* What the agent can do with the atoms, bonds and rings of a structural formula. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  ATOM,
  type Doc,
  ELEMENT,
  ORDER,
  ORDERS,
  ORDER_NAME,
  ORDER_OF,
  PLACE,
  RADICALS,
  RADICAL_OF,
  SMILES,
  STEREO,
  STEREOS,
  atomNamed,
  besideAll,
  bondNamed,
  bondSaid,
  booleanArg,
  changed,
  choiceArg,
  describe,
  idsOfKeys,
  moleculeNamed,
  moleculeSaid,
  placeArg,
  wholeArg,
} from './describe';
import { agentFunction as fn, textArg } from '../../../../../../core/platform/service/agent-kit';
import { addAtom, bondAtoms, elementArg, setCharge, setElement, setStereo, sprout } from '../../format/edit';
import { present } from '../../../../../../core/platform/present';
import { atomIn } from '../../format/model';
import { chargeText, implicitHydrogens } from '../../format/chemistry';
import { partsOf } from '../../format/edit/parts';
import { addGroup, addRing, addSmilesMolecule } from '../../format/edit/groups';

export const building: ReadonlyArray<AgentFunction<Doc>> = [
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
];
