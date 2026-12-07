/* A file, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'file',
  called: 'structure-file',
  label: 'File',
  icon: 'file',
  colour: 'muted',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 490;
