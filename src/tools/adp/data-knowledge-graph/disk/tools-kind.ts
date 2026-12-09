/* A knowledge graph, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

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
  shownFromText: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 110;
