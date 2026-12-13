/* A workspace, as the catalogue has it: a folder of one user that holds that user's repositories. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'admin-workspace',
  called: 'admin-workspace',
  label: 'Workspace',
  icon: 'folder',
  colour: 'muted',
  takes: ['admin-repository'],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue of the administration portal */
export const at = 40;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-symbols'];
