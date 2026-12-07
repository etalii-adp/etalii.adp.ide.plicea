/* A C# file, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'csharp',
  called: 'source-csharp',
  label: 'C# file',
  icon: 'filecode',
  colour: 'purple',
  stored: '.cs',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 280;
