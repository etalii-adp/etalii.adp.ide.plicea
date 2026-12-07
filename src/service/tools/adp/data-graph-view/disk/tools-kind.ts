/* A graph view, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'graphview',
  called: 'data-graph-view',
  label: 'Graph view',
  icon: 'share',
  colour: 'purple',
  stored: '.gview',
  tool: 'graphview',
  word: 'Diagram',
} as const satisfies ToolKind;
