/* A TypeScript component, as the catalogue has it. */
import type { ToolKind, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'tscomponent',
  called: 'component-tscript',
  label: 'TypeScript component',
  icon: 'puzzle',
  colour: 'blue',
  takes: ['typescript', 'group'],
  holdsFiles: true,
  holdsGroups: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 250;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at } satisfies ToolShared;
