/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The Commit tool window of the IDE. What it commits is git storage's
   (src/tools/base/git-storage/), which can be taken away; without it the IDE commits nothing. */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* it reaches the page through what the Git tool window was handed */
export const needs = [
  { tool: 'ide-symbols' },
  { tool: 'ide-git' },
  { tool: 'git-storage', optional: true },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  needs,
  runsOn,
} satisfies ToolShared;
