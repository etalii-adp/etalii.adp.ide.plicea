/* An ontology model, as the catalogue has it. */
import type { ToolKind } from '../../kind';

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
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-toolbox', 'ide-symbols'];
