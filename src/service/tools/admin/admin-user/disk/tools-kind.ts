/* A user, as the catalogue has it: the account, the settings that belong to no project, and the workspaces. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'admin-user',
  called: 'admin-user',
  label: 'User',
  icon: 'user',
  colour: 'green',
  takes: ['admin-workspace'],
} as const satisfies ToolKind;
