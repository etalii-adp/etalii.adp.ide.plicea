/* What the agent can do with a structural formula. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  ATOMS,
  type Doc,
  MOLECULE,
  atomNamed,
  bondNamed,
  booleanArg,
  changed,
  choiceArg,
  idsOfKeys,
  moleculeNamed,
} from './describe';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  cleanUp,
  flipParts,
  hideHydrogens,
  moveParts,
  removeParts,
  rotateParts,
  showHydrogens,
} from '../../format/edit';
import { present } from '../../../../../../core/platform/present';
import { building } from './building-functions';
import { moleculeKey } from '../../format/edit/parts';

const arranging: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'remove_elements',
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
    'arrange_molecule',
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
      const drawn = booleanArg(args, 'drawn');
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

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...building, ...arranging];
