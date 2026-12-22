/* A graph view, as the catalogue has it. */
import type { ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'graphview',
  called: 'data-graph-view',
  label: 'Graph view',
  icon: 'share',
  colour: 'purple',
  stored: '.gview',
  tool: 'graphview',
  word: 'Diagram',
  shownFromText: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 120;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'data-knowledge-graph', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-graph-query', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn } satisfies ToolShared;
