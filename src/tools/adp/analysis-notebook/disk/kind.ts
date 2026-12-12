/* A notebook, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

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
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = ['analysis-query', 'ide-shell'];
