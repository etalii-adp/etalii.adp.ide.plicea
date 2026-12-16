/* A notebook, as the catalogue has it. */
import type { ToolKind, ToolNeed, ToolShared } from '../../../core/platform/kind';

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
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'analysis-query', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs } satisfies ToolShared;
