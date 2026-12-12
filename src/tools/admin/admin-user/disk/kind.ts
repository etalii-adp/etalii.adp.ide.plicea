/* A user, as the catalogue has it: the account, the settings that belong to no project, and the workspaces. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'admin-user',
  called: 'admin-user',
  label: 'User',
  icon: 'user',
  colour: 'green',
  takes: ['admin-workspace'],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue of the administration portal */
export const at = 30;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell'];
