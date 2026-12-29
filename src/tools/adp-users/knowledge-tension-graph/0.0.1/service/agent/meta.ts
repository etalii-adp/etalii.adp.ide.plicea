/* What each function of the tension graph's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_value: { title: 'Add a tension graph value', effect: { does: 'adds' } },
  change_value: {
    title: 'Change a tension graph value',
    effect: { does: 'changes' },
    when: 'Use it to rename a value or its ends, set it, decide it or let it go, or put it elsewhere round the wheel.',
  },
  add_party: { title: 'Add a tension graph party', effect: { does: 'adds' } },
  change_party: { title: 'Change a tension graph party', effect: { does: 'changes' } },
  set_wish: {
    title: 'Set a wish in a tension graph',
    effect: { does: 'changes' },
    when: 'Use it to say what a party wants of a value, how much room it gives and why, or to change that.',
    examples: [
      { party: 'Residents', value: 'Speed limit', wants: 30, room: 10, strength: 4, because: 'Children play there' },
    ],
  },
  set_influence: {
    title: 'Set an influence in a tension graph',
    effect: { does: 'changes' },
    when: 'Use it where one value follows from another, so that it cannot be set by itself.',
    examples: [{ from: 'Parking price', to: 'Visitors by car', effect: -50, certainty: 'likely' }],
  },
  import_graph: {
    title: 'Import into a tension graph',
    effect: { does: 'adds' },
    when: 'Use it rather than the single functions to fill a graph in one call, as from interviews or a report read before.',
    examples: [
      {
        values: [{ name: 'Speed limit', low: '15 km/h', high: '50 km/h', at: 50 }],
        parties: [{ name: 'Residents' }, { name: 'Safety', need: true }],
        wishes: [{ party: 'Residents', value: 'Speed limit', wants: 30, room: 10 }],
      },
    ],
  },
  try_settings: {
    title: 'Try settings of a tension graph',
    effect: { does: 'reads' },
    when: 'Use it to see who a setting would leave out, before anything is changed.',
    examples: [{ settings: [{ value: 'Speed limit', at: 30 }] }],
  },
  set_values: { title: 'Set the values of a tension graph', effect: { does: 'changes' } },
  keep_attempt: { title: 'Keep an attempt in a tension graph', effect: { does: 'adds' } },
  set_attempt: { title: 'Set a tension graph as an attempt', effect: { does: 'changes' } },
  remove_element: { title: 'Remove from a tension graph', effect: { does: 'removes' } },
};
