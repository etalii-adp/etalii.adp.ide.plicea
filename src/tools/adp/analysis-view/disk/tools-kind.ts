/* An analysis view, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'dashboard',
  called: 'analysis-view',
  label: 'Analysis view',
  icon: 'chart',
  colour: 'blue',
  stored: ['view.ded', 'queries.sql'],
  tool: 'dash',
  word: 'Designer',
  /* its view.ded is the document its designer reads */
  shownFromText: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 200;
