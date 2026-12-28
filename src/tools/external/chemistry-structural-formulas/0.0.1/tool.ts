/* A structural formula, drawn and changed as chemists draw one (Peter, 2026-12-18): the molecules of one file of the
   Chemical Markup Language (CML, .cml), their atoms and the bonds between them, shown as skeletal formulas and changed
   with the Toolbox, the Properties, the keys over an atom or a bond and the agent. The first of the family Chemistry. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'chemistry-structural-formulas',
  formerly: ['structural-formula'],
  label: 'Chemistry structural formula',
  icon: 'molecule',
  colour: 'teal',
  stored: '.cml',
  tool: 'chemistry-structural-formulas',
  word: 'Diagram',
  files: true,
  text: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside the music of the Arts */
export const at = 456;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'science',
  about: 'Draw molecules the way a chemist does.',
  keywords: ['chemistry', 'molecule', 'structure', 'skeletal formula', 'CML', 'reaction'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
