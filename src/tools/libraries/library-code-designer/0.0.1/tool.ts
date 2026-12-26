/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The code
   designer library is what the designers of a solution and of a project share in every language (.NET, Node.js, Python
   and Rust): the bar of actions, the tabs of the pages and the page under them, and the one set of columns that the
   fields, the lists and the rows that add to a list stand in, so that they line up alike in each of them
   (client/designer.tsx). It has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Code designer library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The bar, the tabs and the lined up fields of the solution and project designers.',
  keywords: ['library', 'solution', 'project', 'fields', 'layout'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
