/* A timeline, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'timeline',
  called: 'knowledge-timeline',
  label: 'Timeline',
  icon: 'timeline',
  colour: 'blue',
  stored: '.tml',
  tool: 'timeline',
  word: 'Diagram',
} as const satisfies ToolKind;
