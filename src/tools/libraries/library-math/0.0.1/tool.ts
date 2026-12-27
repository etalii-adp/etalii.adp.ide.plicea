/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The library
   of mathematics is what the math designers share (etalii.adp spec 121, FR-060 to FR-066a; spec 122): a formula as rows
   of tokens and boxes with slots, read from and written as MathML presentation markup and as linear text; the keyboard
   that builds a formula up as it is typed; the sheet of formula cards, derivation chains, branches, frames and folds on
   an infinite canvas; and the drawing of both by the browser's own MathML. It knows no file of its own and has no kind:
   it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any tool. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the reader of XML it reads MathML and OpenMath
   with, and what its sheet reaches of the IDE */
export const needs = [
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Math library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The formulas and the math keyboard the mathematics tools share.',
  keywords: ['library', 'mathematics', 'formula', 'MathML'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
