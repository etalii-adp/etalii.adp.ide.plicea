/* A workspace, as the catalogue has it: a folder of one user that holds that user's repositories. */
import type { ToolKind, ToolNeed } from '../../kind';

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
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'admin-repository', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
