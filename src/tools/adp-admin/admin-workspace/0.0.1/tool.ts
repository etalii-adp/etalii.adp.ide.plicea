/* A workspace, as the catalogue has it: a folder of one user that holds that user's repositories. */
import type { ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'admin-workspace',
  called: 'admin-workspace',
  label: 'Workspace',
  icon: 'folder',
  colour: 'muted',
  takes: ['admin-repository'],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue of the administration portal */
export const at = 40;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'admin-repository', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn } satisfies ToolShared;
