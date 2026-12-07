/* A Wardley map, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'wardley',
  called: 'knowledge-wardley-map',
  label: 'Wardley map',
  icon: 'wardley',
  colour: 'green',
  stored: '.owm',
  tool: 'wardley',
  word: 'Diagram',
} as const satisfies ToolKind;
