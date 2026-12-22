/* A sheet of mathematics in MathML (Peter, 2026-12-19; etalii.adp spec 121): formulas typed as they are written on
   paper, in two dimensions, on cards placed freely on an infinite canvas, each card a chain of steps aligned on their
   relation sign that may branch, carry justifications and be gathered in frames, the whole sheet kept in one file of
   MathML (.mml) that any other reader of MathML shows. The first of the family Science. What it shares with the
   OpenMath Math Notation Designer (the edit tree, the keys, the linear text, the sheet and its canvas) is the library
   tool library-math. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'mathml',
  called: 'science-math-mathml',
  label: 'MathML Math Notation Designer',
  icon: 'sigma',
  colour: 'indigo',
  stored: '.mml',
  tool: 'mathml',
  word: 'Designer',
  files: true,
  text: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the Sankey diagram of the Process */
export const at = 459;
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
  about: 'Write formulas and derivations as on paper, on an endless canvas.',
  keywords: ['mathematics', 'formula', 'equation', 'MathML', 'notation', 'derivation', 'algebra'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
