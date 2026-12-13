/* A theme, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'theme',
  called: 'web-theme',
  label: 'Theme',
  icon: 'palette',
  colour: 'teal',
  stored: '.theme.json',
  tool: 'form',
  word: 'Designer',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 230;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-symbols'];
