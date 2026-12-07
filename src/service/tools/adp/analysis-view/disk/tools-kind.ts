/* An analysis view, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'dashboard',
  called: 'analysis-view',
  label: 'Analysis view',
  icon: 'chart',
  colour: 'blue',
  stored: ['view.ded', 'queries.sql'],
  tool: 'dash',
  word: 'Designer',
} as const satisfies ToolKind;
