/* A file, as the catalogue has it. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'structure-file',
  formerly: ['file'],
  label: 'File',
  icon: 'file',
  colour: 'muted',
  system: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 490;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, runsOn } satisfies ToolShared;
