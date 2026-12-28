/* A link, as the catalogue has it: an element whose content comes from a folder of a repository, at a branch or a
   tag. What shows under it is read from there, so it takes nothing itself. */
import type { ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'structure-link',
  formerly: ['link'],
  label: 'Link',
  icon: 'link',
  colour: 'muted',
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 40;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [{ tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn } satisfies ToolShared;
