/* A release pipeline, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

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
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-toolbox', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-problems', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
