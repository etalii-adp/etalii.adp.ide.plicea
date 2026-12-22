/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The frame of the IDE (ToolHost.shell, src/core/client/common/tool/contract.ts, HostShell):
   the window a tool is drawn in, opening items, the document area a tool shows a document in and changes it through,
   the menus, messages and dialogs, the Edit menu and what was copied. */
import type { ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  runsOn,
} satisfies ToolShared;
