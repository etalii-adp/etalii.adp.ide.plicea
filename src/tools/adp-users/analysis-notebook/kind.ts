/* A notebook, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'notebook',
  called: 'analysis-notebook',
  label: 'Notebook',
  icon: 'notebook',
  colour: 'blue',
  stored: '.ipynb',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 210;
/* the tools it depends on, each with the versions that fit and whether it runs without it, and the libraries of its set
   it uses (src/tools/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'analysis-query', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
