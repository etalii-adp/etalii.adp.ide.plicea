/* A theme, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'theme',
  called: 'web-theme',
  label: 'Theme',
  icon: 'palette',
  colour: 'teal',
  stored: '.theme.json',
  tool: 'form',
  word: 'Designer',
} as const satisfies ToolKind;
