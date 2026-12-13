/* A component, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'component',
  called: 'component-web',
  label: 'Component',
  icon: 'puzzle',
  colour: 'purple',
  stored: ['component.ded', 'component.tsx', 'component.css'],
  tool: 'form',
  word: 'Designer',
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 240;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-symbols'];
