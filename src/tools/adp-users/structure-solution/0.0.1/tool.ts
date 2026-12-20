/* A solution, as the catalogue has it. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'solution',
  called: 'structure-solution',
  label: 'Solution',
  icon: 'cube',
  colour: 'blue',
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 10;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
