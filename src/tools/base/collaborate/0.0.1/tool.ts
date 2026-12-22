/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Collaboration
   hosts and joins the sharing of a document (spec 102) and holds the helpers a tool says how its document is shared
   with (etalii.adp spec 113, C4). It has no kind: it cannot be placed in the hierarchy (FR-007, FR-017). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the sharing engine is the IDE's collaboration's
   (etalii.adp spec 116, part C) */
export const needs = [
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'together',
  about: 'Work on one document at the same time as others.',
  keywords: ['sharing', 'live', 'co-editing', 'invite', 'guests', 'teamwork', 'link'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, runsOn, discovery } satisfies ToolShared;
