/* A validation procedure, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'procedure',
  called: 'quality-procedure',
  label: 'Validation procedure',
  icon: 'clipboard',
  colour: 'green',
  stored: '.procedure.ded',
  tool: 'check',
  word: 'Designer',
} as const satisfies ToolKind;
