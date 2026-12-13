/* The users of a data folder, as the catalogue has it: every user, or every former user whose data was kept. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'admin-users',
  called: 'admin-users',
  label: 'Users',
  icon: 'users',
  colour: 'teal',
  takes: ['admin-user'],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue of the administration portal */
export const at = 20;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'admin-user', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
