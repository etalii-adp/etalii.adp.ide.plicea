/* What each function of the structural formula's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_structure: { title: 'Read the structural formula', effect: { does: 'reads', repeatable: true } },
  add_molecule: {
    title: 'Add a molecule from its SMILES',
    effect: { does: 'adds' },
    when: 'Use it to draw a whole compound at once, rather than atom by atom: it is laid out as a chemist draws it.',
    examples: [
      { smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', title: 'Caffeine' },
      { smiles: 'CC(=O)Oc1ccccc1C(=O)O', title: 'Aspirin' },
    ],
  },
  add_atom: { title: 'Add an atom', effect: { does: 'adds' } },
  add_bond: { title: 'Add a bond between two atoms', effect: { does: 'adds' } },
  change_atom: { title: 'Change an atom', effect: { does: 'changes', repeatable: true } },
  change_bond: { title: 'Change a bond', effect: { does: 'changes' } },
  add_ring: {
    title: 'Add a ring',
    effect: { does: 'adds' },
    when: 'Use it to fuse a ring on a bond or hang one on an atom of a molecule that is already drawn.',
  },
  add_group: {
    title: 'Add a group to an atom',
    effect: { does: 'adds' },
    examples: [{ smiles: 'C(=O)O', atom: 'a1' }],
  },
  remove_elements: { title: 'Remove atoms, bonds or molecules', effect: { does: 'removes' } },
  arrange_molecule: {
    title: 'Clean up, flip, turn or move a molecule',
    effect: { does: 'changes' },
    when: 'Use clean_up after building a molecule from atoms and rings, so that every bond has one length and every ring is regular.',
  },
  set_hydrogens_drawn: { title: 'Draw or fold in hydrogens', effect: { does: 'changes' } },
  set_title: { title: 'Set the title of a molecule', effect: { does: 'changes', repeatable: true } },
};
