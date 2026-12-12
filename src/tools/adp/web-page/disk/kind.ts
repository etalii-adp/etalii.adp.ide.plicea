/* A web page, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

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
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-properties', 'ide-toolbox'];
