/* A knowledge graph, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'kgraph',
  called: 'data-knowledge-graph',
  label: 'Knowledge graph',
  icon: 'network',
  colour: 'purple',
  stored: ['graph.yaml'],
  tool: 'kgraph',
  word: 'Designer',
  takes: ['graphview', 'graphquery'],
  shownFromText: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 110;
/* the tools it depends on, each with the versions that fit and whether it runs without it, and the libraries of its set
   it uses (src/tools/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
export const libraries = ['graph-query'];
