/* A solution, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'solution',
  called: 'structure-solution',
  label: 'Solution',
  icon: 'cube',
  colour: 'blue',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 10;
