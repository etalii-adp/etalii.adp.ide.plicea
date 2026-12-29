/* What each function of the sheet's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_sheet: { title: 'Read the sheet', effect: { does: 'reads', repeatable: true } },
  read_formula: {
    title: 'Read a formula',
    effect: { does: 'reads', repeatable: true },
    when: 'Use as "tree" before replace_term, set_property or fold, to find the path of the part.',
  },
  check_sheet: { title: 'Check the sheet', effect: { does: 'reads', repeatable: true } },
  add_card: {
    title: 'Add a card',
    effect: { does: 'adds' },
    examples: [
      { steps: ['2x + 6 = 10', '2x = 4', 'x = 2'], whys: ['', 'subtract 6', 'divide by 2'], numbered: true },
      { steps: ['v = \\frac{ds}{dt}'], definition: true },
    ],
  },
  add_step: {
    title: 'Add a step to a chain',
    effect: { does: 'adds' },
    when: 'Use it to go on with a derivation one step at a time, each with its justification.',
    examples: [{ after: 's…', formula: '= x^2 + 2x + 1', why: 'expand' }],
  },
  replace_step: { title: 'Write a step anew', effect: { does: 'changes' } },
  set_why: { title: 'Justify a step', effect: { does: 'changes' } },
  add_branch: {
    title: 'Branch from a step',
    effect: { does: 'adds' },
    when: 'Use it for cases, as a discriminant greater than, equal to or less than 0.',
  },
  replace_term: { title: 'Replace a part of a formula', effect: { does: 'changes' } },
  set_property: { title: 'Set a property of MathML', effect: { does: 'changes' } },
  fold_term: { title: 'Fold a term under a name', effect: { does: 'changes' } },
  unfold_term: { title: 'Unfold a term', effect: { does: 'changes' } },
  set_card: { title: 'Label or mark a card', effect: { does: 'changes' } },
  move_parts: { title: 'Move cards and frames', effect: { does: 'changes', repeatable: false } },
  frame_cards: { title: 'Put cards in a frame', effect: { does: 'adds' } },
  set_frame: { title: 'Change a frame', effect: { does: 'changes' } },
  remove_parts: { title: 'Take cards, steps or frames away', effect: { does: 'removes' } },
};
