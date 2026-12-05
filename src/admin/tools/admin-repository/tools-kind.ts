/* A repository, as the catalogue has it: one file that says which folder holds the clone. */
import type { ToolKind } from '../../../tools/kind';

export const kind = {
  name: 'admin-repository',
  called: 'admin-repository',
  label: 'Repository',
  icon: 'branch',
  colour: 'orange',
  stored: '.adp',
  files: true,
} as const satisfies ToolKind;
