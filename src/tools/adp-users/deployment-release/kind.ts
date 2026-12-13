/* A release pipeline, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'release',
  called: 'deployment-release',
  label: 'Release pipeline',
  icon: 'rocket',
  colour: 'red',
  stored: ['pipeline.did', 'stages.yaml'],
  tool: 'flow',
  word: 'Diagram',
  shownFromText: true,
  run: 'started',
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 310;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-properties', 'ide-toolbox', 'ide-problems', 'ide-symbols'];
