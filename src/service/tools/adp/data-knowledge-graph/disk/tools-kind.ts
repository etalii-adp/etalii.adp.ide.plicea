/* A knowledge graph, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'kgraph',
  called: 'data-knowledge-graph',
  label: 'Knowledge graph',
  icon: 'network',
  colour: 'purple',
  stored: ['graph.yaml'],
  tool: 'kgraph',
  word: 'Designer',
  takes: ['graphview', 'graphquery'],
} as const satisfies ToolKind;
