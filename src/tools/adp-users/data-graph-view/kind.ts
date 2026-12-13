/* A graph view, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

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
/* the tools it depends on, each with the versions that fit and whether it runs without it, and the libraries of its set
   it uses (src/tools/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'data-knowledge-graph', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
export const libraries = ['graph-query'];
