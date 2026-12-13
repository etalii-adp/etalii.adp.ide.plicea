/* A data pipeline, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'pipeline',
  called: 'data-pipeline',
  label: 'Data pipeline',
  icon: 'flow',
  colour: 'green',
  stored: ['pipeline.did', 'mapping.yaml', 'transform.sql'],
  tool: 'flow',
  word: 'Diagram',
  shownFromText: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 60;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-properties', 'ide-toolbox', 'ide-problems', 'ide-symbols'];
