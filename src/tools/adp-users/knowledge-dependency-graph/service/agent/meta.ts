/* What each function of the dependency graph's agent statement tells the agent beside its name, description and
   parameters (src/tools/_service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../_service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_node: { title: 'Add a dependency graph node', effect: { does: 'adds' } },
  add_nodes: {
    title: 'Add several dependency graph nodes',
    effect: { does: 'adds' },
    when: 'Use it rather than add_node to add several nodes on one row in one call, or a chain of them.',
  },
  change_node: { title: 'Change a dependency graph node', effect: { does: 'changes' } },
  remove_node: { title: 'Remove a dependency graph node', effect: { does: 'removes' } },
  add_dependency: { title: 'Add a dependency', effect: { does: 'adds' } },
  change_dependency: { title: 'Change a dependency', effect: { does: 'changes' } },
  remove_dependency: { title: 'Remove a dependency', effect: { does: 'removes' } },
};
