/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The filter bar is
   what the tools that filter rows share (client/filter-bar.tsx): the knowledge designer's table and the prompt queue.
   It has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that filter rows depend
   on it as on any tool, and take its public faces from the version of it that runs (src/core/loader/loaded.ts, lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): its items draw their icons with the IDE's symbols */
export const needs = [{ tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Filter bar library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The search, filters and tabs above a table or a list.',
  keywords: ['library', 'filter', 'search', 'table'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
