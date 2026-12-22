/* A sheet of mathematics by its meaning (etalii.adp spec 122): formulas written as OpenMath writes them, each operator
   and function a symbol of a content dictionary, kept in one file of the XML encoding (.omt) and placed as cards on an
   infinite canvas, with derivation steps, branches, definitions and frames. Typed with the keyboard of the shared
   library of mathematics, which the MathML Designer uses as well. Of the family Science. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'openmath-sheet',
  called: 'science-math-openmath',
  label: 'OpenMath Designer',
  icon: 'sigma',
  colour: 'indigo',
  stored: '.omt',
  tool: 'openmath-sheet',
  word: 'Designer',
  files: true,
  text: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside the MathML Designer */
export const at = 461;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-math', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'science',
  about: 'Write formulas by what they mean, not only how they look.',
  keywords: ['mathematics', 'formula', 'equation', 'OpenMath', 'semantics', 'algebra'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared). */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
