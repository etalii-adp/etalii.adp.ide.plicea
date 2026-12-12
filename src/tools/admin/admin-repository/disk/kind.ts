/* A repository, as the catalogue has it: one file that says which folder holds the clone. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'admin-repository',
  called: 'admin-repository',
  label: 'Repository',
  icon: 'branch',
  colour: 'orange',
  stored: '.adp',
  /* it opens in the form of its git details, which is asked of the program and reads nothing of the clone */
  tool: 'admin-repository',
  word: 'Designer',
  files: true,
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue of the administration portal */
export const at = 50;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy'];
