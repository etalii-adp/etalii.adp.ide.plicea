/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The files, processes and network of the computer a tool's backend runs on (etalii.adp spec
   116, FR-006, part E): no other tool reads a file, starts a process or reaches the network itself. Its files face is
   here (service/public.ts); its processes and network faces follow. */
import type { ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  runsOn,
} satisfies ToolShared;
