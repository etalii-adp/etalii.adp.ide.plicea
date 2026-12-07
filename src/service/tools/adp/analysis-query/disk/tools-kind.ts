/* A query, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'code',
  called: 'analysis-query',
  label: 'Query',
  icon: 'code',
  colour: 'yellow',
  stored: '.sql',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;
