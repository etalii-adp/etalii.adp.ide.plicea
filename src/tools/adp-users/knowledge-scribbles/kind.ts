/* Scribbles, as the catalogue has it: a surface to draw on by hand. */
import type { ToolKind, ToolNeed } from '../../kind';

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
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-toolbox', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-agent', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'ide-settings', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
