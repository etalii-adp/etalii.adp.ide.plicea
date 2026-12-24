/* What each function of the graph query's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_query: {
    title: 'Write a graph query',
    effect: { does: 'changes' },
    examples: [{ query: 'MATCH (a)-[]->(b)\nRETURN a.type AS type, count(b) AS relations', shows: 'table' }],
  },
  run_query: {
    title: 'Run a graph query',
    effect: { does: 'reads' },
    when: 'Use it to answer a question from the knowledge graph, or to try a query before you write it.',
  },
};
