/* A data source, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'source',
  called: 'data-source',
  label: 'Data source',
  icon: 'plug',
  colour: 'teal',
  stored: '.source.yaml',
  tool: 'form',
  word: 'Designer',
} as const satisfies ToolKind;
