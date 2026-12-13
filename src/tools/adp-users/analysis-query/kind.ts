/* A query, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'code',
  called: 'analysis-query',
  label: 'Query',
  icon: 'code',
  colour: 'yellow',
  stored: '.sql',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 480;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [{ tool: 'ide-shell', min: '0.0.1', max: '1.0.0' }] as const satisfies readonly ToolNeed[];
