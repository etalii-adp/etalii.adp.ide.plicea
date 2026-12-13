/* A knowledge table, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'knowledgetable',
  called: 'knowledge-designer',
  label: 'Knowledge table',
  icon: 'sheet',
  colour: 'yellow',
  stored: '.adp',
  tool: 'table',
  word: 'Designer',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'designer',
    option: 'Knowledge designer',
    about: 'Tables of what is known, with typed properties, views and relations',
    item: 'Knowledge',
    itemAbout: 'A table of what is known, to add properties and views to.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 390;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 4;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-problems', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-agent', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'ide-settings', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
