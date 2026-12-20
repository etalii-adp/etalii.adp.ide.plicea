/* The administration portal, as its catalogue has it: the root of a data folder. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'admin-portal',
  called: 'admin-portal',
  label: 'Administration',
  icon: 'shield',
  colour: 'blue',
  takes: ['admin-users'],
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue of the administration portal */
export const at = 10;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
