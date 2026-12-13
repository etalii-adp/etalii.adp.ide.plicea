/* An analysis view, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'dashboard',
  called: 'analysis-view',
  label: 'Analysis view',
  icon: 'chart',
  colour: 'blue',
  stored: ['view.ded', 'queries.sql'],
  tool: 'dash',
  word: 'Designer',
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 200;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
