/* What each function of the mind map's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and examples. */
import type { AgentFunctionMeta } from '../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_node: {
    title: 'Add a mind map node',
    effect: { does: 'adds' },
    examples: [{ parent: 'Holiday', text: 'Packing list', note: 'Check the weather first' }],
  },
  add_nodes: {
    title: 'Add several mind map nodes',
    effect: { does: 'adds' },
    when: 'Use it rather than add_node to add several branches under one node in one call.',
    examples: [{ parent: 'Holiday', texts: ['Travel', 'Stay', 'Budget'] }],
  },
  import_nodes: {
    title: 'Import mind map nodes',
    effect: { does: 'adds' },
    when: 'Use it rather than add_node or add_nodes to add a whole outline, several levels deep, in one call.',
    examples: [
      {
        parent: 'Holiday',
        nodes: [
          { text: 'Travel', key: 'travel' },
          { text: 'Train', parent: 'travel' },
          { text: 'Budget', colour: 'green' },
        ],
      },
    ],
  },
  change_node: { title: 'Change a mind map node', effect: { does: 'changes' } },
  move_node: {
    title: 'Move a mind map node',
    effect: { does: 'changes' },
    examples: [
      { node: 'Budget', parent: 'Travel' },
      { node: 'Budget', position: 0 },
    ],
  },
  remove_node: { title: 'Remove a mind map node', effect: { does: 'removes' } },
};
