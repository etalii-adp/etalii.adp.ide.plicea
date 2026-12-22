/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The collaboration of a document (ToolHost.collaboration, HostCollaborate, spec 102):
   offering Collaborate, and drawing and reporting what the others do. Its public.ts gives the tools what they describe
   their sharing with, and its client/public.ts the sharing engine (etalii.adp spec 116, part C). Sharing itself is the
   collaborate tool's, which can be taken away; without it nothing is shared. */
import type { ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  runsOn,
} satisfies ToolShared;
