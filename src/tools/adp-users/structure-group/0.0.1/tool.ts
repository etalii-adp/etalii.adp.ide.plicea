/* A group, as the catalogue has it. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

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

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
