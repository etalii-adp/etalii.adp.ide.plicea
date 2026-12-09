/* The administration portal, as its catalogue has it: the root of a data folder. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'admin-portal',
  called: 'admin-portal',
  label: 'Administration',
  icon: 'shield',
  colour: 'blue',
  takes: ['admin-users'],
  system: true,
} as const satisfies ToolKind;
