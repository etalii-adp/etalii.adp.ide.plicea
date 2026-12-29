/* What each function of the Sankey diagram's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_node: { title: 'Add a Sankey node', effect: { does: 'adds' } },
  import_flows: {
    title: 'Import Sankey nodes and flows',
    effect: { does: 'adds' },
    when: 'Use it rather than add_node and add_flow to add several nodes and flows in one call, as a whole diagram from a table of figures.',
    examples: [
      {
        nodes: [
          { name: 'Coal', key: 'coal', colour: 'brown' },
          { name: 'Electricity', key: 'power', colour: 'blue' },
        ],
        flows: [
          { from: 'coal', to: 'power', value: 120 },
          { from: 'Electricity', to: 'Homes', value: 80 },
        ],
      },
    ],
  },
  change_node: { title: 'Change a Sankey node', effect: { does: 'changes' } },
  move_node: {
    title: 'Move a Sankey node',
    effect: { does: 'changes' },
    when: 'Use it to put a node in another column, or in another place among the nodes of its column.',
  },
  remove_node: { title: 'Remove a Sankey node', effect: { does: 'removes' } },
  add_flow: { title: 'Add a Sankey flow', effect: { does: 'adds' } },
  change_flow: { title: 'Change a Sankey flow', effect: { does: 'changes' } },
  remove_flow: { title: 'Remove a Sankey flow', effect: { does: 'removes' } },
  change_diagram: {
    title: 'Change the Sankey diagram',
    effect: { does: 'changes' },
    when: 'Use it for what holds for the whole diagram: how values are written, whose colour flows take, and how thick it is drawn.',
  },
  arrange_diagram: {
    title: 'Arrange the Sankey diagram',
    effect: { does: 'changes' },
    when: 'Use it after adding many nodes and flows, so that the bands cross as little as they can.',
  },
};
