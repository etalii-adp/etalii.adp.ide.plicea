/* A C# file, as the catalogue has it. */
import type { ToolKind } from '../../../../../tools/kind';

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
