/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The code
   tests library is the Tests view of code, whatever its language is: the tests at or below a level of the hierarchy as a
   tree, what each came to, and running them. .NET XUnit Tests, Node.js Tests, Python Tests and Rust Tests are made of it,
   each with what its language finds and runs (client/language.ts). It has no kind: it cannot be placed in the hierarchy
   (etalii.adp spec 113, FR-007). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the record of the runs of an item, the bar of actions
   and its icons, and the faces of the page it opens files and finds items through */
export const needs = [
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-runs', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Code tests library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The Tests view of code, the same for .NET, Node.js, Python and Rust.',
  keywords: ['library', 'testing', 'unit tests', 'results', 'code'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
