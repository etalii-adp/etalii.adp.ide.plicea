/* What a structural formula offers the agent a person set (src/core/platform/service/agent.ts): its molecules in words,
   each with its formula, masses, SMILES, atoms and bonds by their ids, and the functions that change it as the Toolbox,
   the Properties and the context menu of the diagram do, through the same operations (format/edit.ts): a whole
   molecule from its SMILES, laid out as a chemist draws it, which is how the agent draws most; an atom, a bond, a ring
   or a group added where it is asked; atoms and bonds changed and taken away; molecules cleaned up, flipped, turned and
   moved. Every parameter is of its own type: an atom and a bond by their id, a molecule by its id or its title, an
   order and a stereo by their names, a charge and a size as whole numbers. Each change answers what it made, by its
   ids, and what is wrong afterwards. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { readCml } from '../../format/read-cml';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'chemistry',
  about:
    'A structural formula is a file of the Chemical Markup Language (CML) with molecules of atoms and bonds, which the diagram draws as skeletal formulas. Read it with read_structure first. Draw a whole compound with add_molecule from its SMILES, which lays it out as a chemist would; use add_atom, add_bond, add_ring and add_group to build on it, and change_atom, change_bond, remove and arrange to change it. Atoms and bonds are named by their ids as read_structure lists them, a molecule by its id or title. Places are in ångströms, y upwards; a bond is 1.5 long. Hydrogens on carbon and the other atoms follow from their valence and are not drawn unless asked.',
  read: source => source,
  write: doc => doc,
  unread: doc => readCml(doc).fault?.message,
  describe,
  functions: withMeta(functions, meta),
};
