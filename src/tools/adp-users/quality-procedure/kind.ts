/* A validation procedure, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'procedure',
  called: 'quality-procedure',
  label: 'Validation procedure',
  icon: 'clipboard',
  colour: 'green',
  stored: '.procedure.ded',
  tool: 'check',
  word: 'Designer',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 340;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-symbols'];
