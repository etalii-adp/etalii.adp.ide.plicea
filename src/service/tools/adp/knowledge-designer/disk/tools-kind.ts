/* A knowledge table, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'knowledgetable',
  called: 'knowledge-designer',
  label: 'Knowledge table',
  icon: 'sheet',
  colour: 'yellow',
  stored: '.adp',
  tool: 'table',
  word: 'Designer',
  files: true,
} as const satisfies ToolKind;
