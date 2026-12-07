/* A knowledge base, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'knowledgebase',
  called: 'knowledge-base',
  label: 'Knowledge base',
  icon: 'table',
  colour: 'yellow',
  stored: '.kb.yaml',
  tool: 'knowledge',
  word: 'Designer',
} as const satisfies ToolKind;
