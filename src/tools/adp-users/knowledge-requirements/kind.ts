/* A hierarchical requirements, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'requirements',
  called: 'knowledge-requirements',
  label: 'Hierarchical requirements',
  icon: 'reqtree',
  colour: 'blue',
  stored: '.requirements.md',
  tool: 'reqs',
  word: 'Designer',
  areas: ['Knowledge management'],
  offer: {
    id: 'requirements',
    option: 'Hierarchical requirement designer',
    about: 'Goals, and the requirements under them',
    item: 'Requirements',
    itemAbout: 'The goals, and the requirements under them.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 450;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 10;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
