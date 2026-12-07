/* A TypeScript file, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'typescript',
  called: 'source-tscript',
  label: 'TypeScript file',
  icon: 'filecode',
  colour: 'blue',
  stored: '.ts',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 260;
