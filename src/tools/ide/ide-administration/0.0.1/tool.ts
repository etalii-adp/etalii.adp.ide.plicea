/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The administration (ToolHost.administration, HostAdministration, etalii.adp spec 116, FR-001):
   what the administration portal has and no project has, its users, repositories and their sizes, and what an
   administrator does to an account; and, for the form on disk, the facts of a repository of a data folder
   (disk/public.ts). Only the portal's own tools reach it. */
import type { ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  runsOn,
} satisfies ToolShared;
