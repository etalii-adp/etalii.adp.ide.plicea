/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/tools/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The Git tool window of the IDE. What it shows is git storage's
   (src/tools/base/git-storage/), which can be taken away; without it the IDE shows no git. */
import type { ToolShared } from '../../kind';

export const tool = {
  system: true,
} satisfies ToolShared;
