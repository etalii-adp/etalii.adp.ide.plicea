/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/tools/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The hierarchy of the project (ToolHost.hierarchy, HostHierarchy): its items and their
   documents, the kinds of the catalogue, the selection, and the one way a tool carries out a command on the stores.
   The Explorer shows it. */
import type { ToolShared } from '../../kind';

export const tool = {
  system: true,
} satisfies ToolShared;
