/* What each function of the Agent Behavior Modelling diagram's agent statement tells the agent beside its name,
   description and parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does,
   and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_node: {
    title: 'Add a node',
    effect: { does: 'adds' },
    when: 'Use it for one step, check or branch of the behavior; for a whole behavior at once use import_nodes.',
    examples: [{ kind: 'check', label: 'The failing test is known', under: '1' }],
  },
  import_nodes: {
    title: 'Import nodes',
    effect: { does: 'adds' },
    when: 'Use it to write a whole behavior, or a large part of one, in one call: give each node a key and name it in the under of the nodes beneath it.',
    examples: [
      {
        nodes: [
          { kind: 'sequence', label: 'Answer a support request', key: 'root' },
          { kind: 'ask', label: 'What is the order number?', under: 'root' },
          {
            kind: 'check',
            label: 'The order is in the order system',
            under: 'root',
            notes: 'Look it up there, never guess.',
          },
        ],
      },
    ],
  },
  change_node: {
    title: 'Change a node',
    effect: { does: 'changes' },
    when: 'Use it to relabel a node, to turn it into another kind, to set how often a retry tries, or to write or clear its notes.',
  },
  move_node: {
    title: 'Move a node',
    effect: { does: 'changes' },
    when: 'Use it to put a node, with everything beneath it, under another node, at the roots, or at another position among its siblings.',
  },
  arrange_diagram: { title: 'Arrange the diagram', effect: { does: 'changes' } },
  remove_node: { title: 'Remove a node', effect: { does: 'removes' } },
};
