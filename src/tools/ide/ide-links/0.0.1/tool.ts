/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. Linking items of several documents (ToolHost.links, HostLinks): the entry Link of the context
   menu of an item of a diagram, the dialog it opens, and Edit › Link › Find Potential Duplicates. Which documents hold
   each id is the program's (src/core/service/workspace/agent/items.ts); what a diagram holds and how it follows an update is
   its own (src/core/platform/service/items.ts). */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [{ tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  needs,
  runsOn,
} satisfies ToolShared;
