/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/tools/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The Git tool window of the IDE. What it shows is git storage's
   (src/tools/base/git-storage/), which can be taken away; without it the IDE shows no git. */
import type { ToolShared, ToolNeed } from '../../kind';

/* what it shows is git storage's, and without it it shows no git */
export const needs = [
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'git-storage', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

export const tool = {
  system: true,
  needs,
} satisfies ToolShared;
