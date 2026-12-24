/* What each function of the graph view's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_query: {
    title: 'Write the query of a graph view',
    effect: { does: 'changes' },
    examples: [{ query: "MATCH (s:Substation {name: 'Lage Weide'})-[:feeds]->(f:Feeder)" }],
  },
  set_layout: { title: 'Lay out a graph view', effect: { does: 'changes' } },
  list_nodes: { title: 'List the nodes of a graph view', effect: { does: 'reads' } },
  move_nodes: { title: 'Move nodes of a graph view', effect: { does: 'changes' } },
};
