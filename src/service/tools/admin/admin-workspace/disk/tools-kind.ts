/* A workspace, as the catalogue has it: a folder of one user that holds that user's repositories. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'admin-workspace',
  called: 'admin-workspace',
  label: 'Workspace',
  icon: 'folder',
  colour: 'muted',
  takes: ['admin-repository'],
} as const satisfies ToolKind;
