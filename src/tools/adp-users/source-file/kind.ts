/* A source file, as the catalogue has it. A recipe of the New Project wizard brings it: no kind takes one unless a
   level says so. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'srcfile',
  called: 'source-file',
  label: 'Source file',
  icon: 'filecode',
  colour: 'blue',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 540;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [{ tool: 'ide-shell', min: '0.0.1', max: '1.0.0' }] as const satisfies readonly ToolNeed[];
