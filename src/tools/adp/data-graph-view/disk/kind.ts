/* A graph view, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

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
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = ['data-knowledge-graph', 'graph-query', 'ide-shell'];
