/* A Python file, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'python',
  called: 'source-python',
  label: 'Python file',
  icon: 'filecode',
  colour: 'blue',
  stored: '.py',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 300;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [{ tool: 'ide-shell', min: '0.0.1', max: '1.0.0' }] as const satisfies readonly ToolNeed[];
