/* A web page, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'page',
  called: 'web-page',
  label: 'Web page',
  icon: 'window',
  colour: 'teal',
  stored: ['page.html', 'page.css'],
  tool: 'page',
  word: 'Designer',
  files: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 220;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-toolbox', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-settings', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
