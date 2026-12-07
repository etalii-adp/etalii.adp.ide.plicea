/* The administration portal, as its catalogue has it: the root of a data folder. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'admin-portal',
  called: 'admin-portal',
  label: 'Administration',
  icon: 'shield',
  colour: 'blue',
  takes: ['admin-users'],
} as const satisfies ToolKind;
