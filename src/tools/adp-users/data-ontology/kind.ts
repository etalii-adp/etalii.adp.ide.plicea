/* An ontology model, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'ontology',
  called: 'data-ontology',
  label: 'Ontology model',
  icon: 'graph',
  colour: 'purple',
  stored: ['model.did', 'shapes.ttl'],
  tool: 'onto',
  word: 'Diagram',
  takes: ['entity'],
  shownFromText: true,
  holdsFiles: true,
  areas: ['Data'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 90;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-toolbox', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
