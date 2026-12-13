/* A graph query, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'graphquery',
  called: 'data-graph-query',
  label: 'Graph query',
  icon: 'search',
  colour: 'purple',
  stored: '.gql',
  tool: 'graphquery',
  word: 'Editor',
  shownFromText: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 130;
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = ['data-knowledge-graph', 'graph-query', 'ide-shell', 'ide-symbols'];
