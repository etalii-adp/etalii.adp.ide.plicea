/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The settings of a project (etalii.adp spec 116, FR-012, part D): a tool's backend reads and
   writes the settings files of an item through its service/public.ts. */
import type { ToolShared } from '../../../../core/platform/kind';

export const tool = {
  system: true,
} satisfies ToolShared;
