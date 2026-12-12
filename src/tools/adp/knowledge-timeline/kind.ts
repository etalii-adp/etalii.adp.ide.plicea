/* A timeline, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'timeline',
  called: 'knowledge-timeline',
  label: 'Timeline',
  icon: 'timeline',
  colour: 'blue',
  stored: '.tml',
  tool: 'timeline',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'timeline',
    option: 'Timeline diagram',
    about: 'What lasts how long, the moments that matter, and what leads to what',
    item: 'Timeline',
    itemAbout: 'A timeline of the periods and moments ahead.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 360;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 2;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-properties', 'ide-problems', 'ide-collaboration', 'ide-agent'];
