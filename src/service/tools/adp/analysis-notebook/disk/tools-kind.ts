/* A notebook, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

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
