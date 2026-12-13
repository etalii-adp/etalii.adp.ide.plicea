/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/tools/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The Properties (ToolHost.properties, HostProperties): the part of a tool they show in place
   of the selection, and the rows a tool shows there. */
import type { ToolShared } from '../../kind';

export const tool = {
  system: true,
} satisfies ToolShared;
