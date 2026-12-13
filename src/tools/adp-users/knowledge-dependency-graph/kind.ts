/* A dependency graph, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'depgraph',
  called: 'knowledge-dependency-graph',
  label: 'Dependency graph',
  icon: 'depgraph',
  colour: 'teal',
  stored: '.dgr',
  tool: 'deps',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'dependencies',
    option: 'Dependency graph',
    about: 'What has to be there before what',
    item: 'Dependency graph',
    itemAbout: 'A graph of what has to be there first.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 370;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 3;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-problems', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'ide-agent', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
