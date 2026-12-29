/* What each function of the OpenMath sheet's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it
   and an example. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_sheet: { title: 'Read the OpenMath sheet', effect: { does: 'reads', repeatable: true } },
  find_symbols: {
    title: 'Find symbols of the content dictionaries',
    effect: { does: 'reads', repeatable: true },
    when: 'Use it before writing a formula with a symbol whose dictionary and name you are not sure of.',
    examples: [{ query: 'derivative' }, { query: 'greatest common divisor', limit: 5 }],
  },
  describe_symbol: {
    title: 'Describe a symbol',
    effect: { does: 'reads', repeatable: true },
    examples: [{ cd: 'calculus1', name: 'int' }],
  },
  add_formula: {
    title: 'Add a formula on a card',
    effect: { does: 'adds' },
    examples: [{ popcorn: 'transc1.sin($x) ^ 2 + transc1.cos($x) ^ 2 = 1', label: 'Pythagorean identity' }],
  },
  add_step: {
    title: 'Add a step to a derivation',
    effect: { does: 'adds' },
    when: 'Use it to go on from a step: the new step is related to it, by = unless another relation is given.',
    examples: [{ after: 's1', popcorn: '$x ^ 2 + 2 * $x + 1', why: 'expanding the square' }],
  },
  add_branch: {
    title: 'Branch from a step',
    effect: { does: 'adds' },
    when: 'Use it to go on from a step another way, beside the derivation it is in.',
  },
  replace_formula: { title: 'Replace the formula of a step', effect: { does: 'changes', repeatable: true } },
  replace_term: {
    title: 'Replace a term of a step',
    effect: { does: 'changes' },
    examples: [{ step: 's2', term: '1', popcorn: '$y' }],
  },
  set_step: { title: 'Set the relation and reason of a step', effect: { does: 'changes', repeatable: true } },
  make_definition: { title: 'Make a term a definition', effect: { does: 'changes' } },
  put_definition_back: { title: 'Put a definition back', effect: { does: 'changes' } },
  rename_variable: { title: 'Rename a variable in a step', effect: { does: 'changes' } },
  set_attribution: {
    title: 'Set an attribution of a term',
    effect: { does: 'changes', repeatable: true },
    examples: [{ step: 's1', term: '1', key: 'sts.type', popcorn: 'setname1.R' }],
  },
  move_cards: { title: 'Move cards', effect: { does: 'changes' } },
  frame_cards: { title: 'Frame cards', effect: { does: 'adds' } },
  remove_parts: { title: 'Remove cards, steps or frames', effect: { does: 'removes' } },
  set_card: { title: 'Label or mark a card', effect: { does: 'changes' } },
  set_frame: { title: 'Change a frame', effect: { does: 'changes' } },
};
