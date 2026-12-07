/* A graph query, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'graphquery',
  called: 'data-graph-query',
  label: 'Graph query',
  icon: 'search',
  colour: 'purple',
  stored: '.gql',
  tool: 'graphquery',
  word: 'Editor',
} as const satisfies ToolKind;
