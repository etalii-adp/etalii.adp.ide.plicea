/* A knowledge graph, as the catalogue has it. */
import type { ToolKind } from '../../kind';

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
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = ['graph-query', 'ide-shell', 'ide-hierarchy', 'ide-properties', 'ide-symbols'];
