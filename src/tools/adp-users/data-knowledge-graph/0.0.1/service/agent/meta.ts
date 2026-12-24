/* What each function of the knowledge graph's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  ask: {
    title: 'Ask a knowledge graph',
    effect: { does: 'reads' },
    when: 'Use it to answer a question from the graph, rather than reading all of its nodes.',
    examples: [{ query: 'MATCH (a:Person)-[:memberOf]->(t:Team) RETURN t.name AS team, count(a) AS people' }],
  },
  add_type: {
    title: 'Add a node type to a knowledge graph',
    effect: { does: 'adds' },
    examples: [{ name: 'Person', colour: 'blue', properties: ['role'] }],
  },
  change_type: { title: 'Change a node type of a knowledge graph', effect: { does: 'changes' } },
  remove_type: { title: 'Remove a node type from a knowledge graph', effect: { does: 'removes' } },
  add_relation_type: {
    title: 'Add a relation type to a knowledge graph',
    effect: { does: 'adds' },
    examples: [{ name: 'memberOf', from: 'Person', to: 'Team' }],
  },
  change_relation_type: { title: 'Change a relation type of a knowledge graph', effect: { does: 'changes' } },
  remove_relation_type: { title: 'Remove a relation type from a knowledge graph', effect: { does: 'removes' } },
  add_nodes: {
    title: 'Add nodes to a knowledge graph',
    effect: { does: 'adds' },
    examples: [{ nodes: [{ type: 'Person', name: 'Dana', values: [{ property: 'role', value: 'Lead' }] }] }],
  },
  change_node: { title: 'Change a node of a knowledge graph', effect: { does: 'changes' } },
  remove_node: { title: 'Remove a node from a knowledge graph', effect: { does: 'removes' } },
  add_relations: {
    title: 'Relate nodes of a knowledge graph',
    effect: { does: 'adds' },
    examples: [{ relations: [{ from: 'Dana', relation: 'memberOf', to: 'Grid team' }] }],
  },
  remove_relation: { title: 'Remove a relation from a knowledge graph', effect: { does: 'removes' } },
};
