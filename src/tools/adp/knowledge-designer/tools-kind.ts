/* A knowledge table, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'knowledgetable',
  called: 'knowledge-designer',
  label: 'Knowledge table',
  icon: 'sheet',
  colour: 'yellow',
  stored: '.knowledge.yaml',
  tool: 'table',
  word: 'Designer',
} as const satisfies ToolKind;
