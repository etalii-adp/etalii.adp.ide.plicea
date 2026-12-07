/* A dependency graph, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'depgraph',
  called: 'knowledge-dependency-graph',
  label: 'Dependency graph',
  icon: 'depgraph',
  colour: 'teal',
  stored: '.dgr',
  tool: 'deps',
  word: 'Diagram',
} as const satisfies ToolKind;
