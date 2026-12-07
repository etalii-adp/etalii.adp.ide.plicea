/* A vocabulary, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'vocabulary',
  called: 'data-vocabulary',
  label: 'Vocabulary',
  icon: 'list',
  colour: 'purple',
  stored: '.skos.ttl',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 100;
