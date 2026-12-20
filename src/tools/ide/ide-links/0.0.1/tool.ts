/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. Linking items of several documents (ToolHost.links, HostLinks): the entry Link of the context
   menu of an item of a diagram, the dialog it opens, and Edit › Link › Find Potential Duplicates. Which documents hold
   each id is the program's (src/core/service/workspace/items.ts); what a diagram holds and how it follows an update is
   its own (src/core/platform/service/items.ts). */
import type { ToolShared, ToolNeed } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [{ tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

export const tool = {
  system: true,
  needs,
} satisfies ToolShared;
