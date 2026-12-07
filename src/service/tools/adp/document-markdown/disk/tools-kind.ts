/* A document, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'doc',
  called: 'document-markdown',
  label: 'Document',
  icon: 'doc',
  colour: 'muted',
  stored: '.md',
  tool: 'doc',
  word: 'Editor',
  areas: ['Knowledge management', 'Documentation'],
} as const satisfies ToolKind;
