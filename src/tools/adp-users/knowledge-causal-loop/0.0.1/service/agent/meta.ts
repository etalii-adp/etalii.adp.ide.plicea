/* What each function of the causal loop diagram's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and
   examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_variable: { title: 'Add a variable', effect: { does: 'adds' }, examples: [{ name: 'Population' }] },
  rename_variable: { title: 'Rename a variable', effect: { does: 'changes' } },
  move_variable: { title: 'Move a variable', effect: { does: 'changes' } },
  remove_variable: { title: 'Remove a variable', effect: { does: 'removes' } },
  set_arrow: {
    title: 'Draw or change an arrow',
    effect: { does: 'changes' },
    when: 'Use it both to draw a new arrow and to change one that is there: there is no function that only adds one.',
    examples: [
      { from: 'Births', to: 'Population', sign: '+' },
      { from: 'Population', to: 'Resources', sign: '-', delay: true },
    ],
  },
  remove_arrow: { title: 'Remove an arrow', effect: { does: 'removes' } },
  mark_loop: {
    title: 'Mark a loop',
    effect: { does: 'adds' },
    when: 'Draw its arrows first: a loop is marked on arrows that are there, naming its variables in the order the arrows run.',
    examples: [{ name: 'Growth', variables: ['Population', 'Births'], type: 'R' }],
  },
  change_loop: { title: 'Change a loop', effect: { does: 'changes' } },
  remove_loop: { title: 'Remove the mark of a loop', effect: { does: 'removes' } },
  set_inspection: {
    title: 'Say what is better for a variable',
    effect: { does: 'changes' },
    examples: [{ variable: 'Pollution', inspection: 'empty' }],
  },
  set_pressure: {
    title: 'Set the external pressure of a variable',
    effect: { does: 'changes' },
    examples: [{ variable: 'Births', pressure: 0.6 }],
  },
  set_impact: {
    title: 'Set the impact of a variable in a scenario',
    effect: { does: 'changes' },
    when: 'Select a scenario with select_scenario first: under None there is nothing to set.',
    examples: [{ variable: 'Births', impact: 2 }],
  },
  add_scenario: { title: 'Add a scenario', effect: { does: 'adds' } },
  rename_scenario: { title: 'Rename a scenario', effect: { does: 'changes' } },
  remove_scenario: { title: 'Remove a scenario', effect: { does: 'removes' } },
  select_scenario: { title: 'Select a scenario', effect: { does: 'changes' }, examples: [{ scenario: 'none' }] },
};
