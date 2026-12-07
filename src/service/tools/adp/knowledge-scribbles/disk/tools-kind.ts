/* Scribbles, as the catalogue has it: a surface to draw on by hand. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'scribbles',
  called: 'knowledge-scribbles',
  label: 'Scribbles',
  icon: 'brush',
  colour: 'orange',
  stored: '.adp',
  tool: 'scribbles',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;
