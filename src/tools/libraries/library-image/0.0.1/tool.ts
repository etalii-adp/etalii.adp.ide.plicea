/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The image
   library is what a tool shows and edits a picture with: what a file is as a picture (format.ts), Fabric.js (MIT), which
   draws on it and lets a person select, move, scale and turn what is drawn, and saving what was drawn as PNG, JPEG, BMP
   or GIF. It has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend
   on it as on any tool, and take its public faces from the version of it that runs (src/core/loader/loaded.ts,
   lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'What shows a picture and edits it.',
  keywords: ['library', 'picture', 'drawing'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what Settings > Tools call it */
export const label = 'Image library';

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
