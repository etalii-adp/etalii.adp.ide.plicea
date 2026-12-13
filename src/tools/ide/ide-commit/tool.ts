/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/tools/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The Commit tool window of the IDE. What it commits is git storage's
   (src/tools/base/git-storage/), which can be taken away; without it the IDE commits nothing. */
import type { ToolShared, ToolNeed } from '../../kind';

/* it reaches the page through what the Git tool window was handed */
export const needs = [
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-git', min: '0.0.1', max: '1.0.0' },
  { tool: 'git-storage', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

export const tool = {
  system: true,
  needs,
} satisfies ToolShared;
