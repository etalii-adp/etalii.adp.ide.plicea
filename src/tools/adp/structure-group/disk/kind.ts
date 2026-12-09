/* A group, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'group',
  called: 'structure-group',
  label: 'Group',
  icon: 'folder',
  colour: 'muted',
  everywhere: true,
  inherits: true,
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 30;
