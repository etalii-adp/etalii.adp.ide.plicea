/* A mind map, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'mindmap',
  called: 'knowledge-mind-map',
  label: 'Mind map',
  icon: 'mindmap',
  colour: 'purple',
  stored: '.mm',
  tool: 'mind',
  word: 'Diagram',
  files: true,
} as const satisfies ToolKind;
