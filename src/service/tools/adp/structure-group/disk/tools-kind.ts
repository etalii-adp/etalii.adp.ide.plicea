/* A group, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'group',
  called: 'structure-group',
  label: 'Group',
  icon: 'folder',
  colour: 'muted',
  everywhere: true,
} as const satisfies ToolKind;
