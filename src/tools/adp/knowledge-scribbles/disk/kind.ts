/* Scribbles, as the catalogue has it: a surface to draw on by hand. */
import type { ToolKind } from '../../../kind';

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

/* where it stands in the catalogue, among the kinds of its set */
export const at = 400;
/* the tools it is made of: it is shared through collaborate (etalii.adp spec 113, FR-016) */
export const needs = ['collaborate'];
