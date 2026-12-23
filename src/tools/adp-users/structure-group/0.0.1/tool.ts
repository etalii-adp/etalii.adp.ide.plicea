/* A group, as the catalogue has it. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'group',
  called: 'structure-group',
  /* a C# console application and a Python project were a folder of source files and groups on a canvas, which a group is
     too; one that is built is a .NET Project or a Python Project (Peter, 2026-12-22) */
  formerly: ['application-console-csharp', 'application-project-python'],
  label: 'Group',
  icon: 'folder',
  colour: 'muted',
  everywhere: true,
  inherits: true,
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 30;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, runsOn } satisfies ToolShared;
