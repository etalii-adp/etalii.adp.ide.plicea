/* What each function of the mind map's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_hierarchy: {
    title: 'Read a mind map node as indented text',
    effect: { does: 'reads', repeatable: true },
    when: 'Use it when a person wants a branch as a bulleted text to paste elsewhere.',
    examples: [{ node: 'Holiday' }],
  },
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
  set_map_text_mode: {
    title: 'Set the text mode of a mind map',
    effect: { does: 'changes' },
    when: 'Use it to change how every node without a text mode of its own shows its text; change_node sets one node.',
    examples: [{ mode: 'multiline' }],
  },
  add_note: {
    title: 'Add a note to a mind map',
    effect: { does: 'adds' },
    when: "Use it for a remark beside the nodes; a node's own note (add_node, change_node) shows only where the pointer rests on it.",
    examples: [{ text: 'Ask the team about the **budget**', colour: 'blue', x: 200, y: -200 }],
  },
  change_note: {
    title: 'Change a note of a mind map',
    effect: { does: 'changes' },
    examples: [{ note: 'abc123', text: '- [x] Budget agreed' }],
  },
  remove_note: { title: 'Remove a note of a mind map', effect: { does: 'removes' } },
};
