/* A C# console application, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'csapp',
  called: 'application-console-csharp',
  label: 'C# console application',
  icon: 'terminal',
  colour: 'purple',
  takes: ['csharp', 'group'],
  holdsFiles: true,
  holdsGroups: true,
  areas: ['Applications'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 270;
