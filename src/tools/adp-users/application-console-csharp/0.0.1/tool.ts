/* A C# console application, as the catalogue has it. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../core/platform/kind';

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

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, runsOn } satisfies ToolShared;
