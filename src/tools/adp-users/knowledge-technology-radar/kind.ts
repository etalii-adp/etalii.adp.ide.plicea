/* A technology radar, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'hypecycle',
  called: 'knowledge-technology-radar',
  label: 'Technology radar',
  icon: 'hypecycle',
  colour: 'orange',
  stored: '.radar.yaml',
  tool: 'hype',
  word: 'Diagram',
  areas: ['Knowledge management'],
  offer: {
    id: 'hypecycle',
    option: 'Technology radar',
    about: 'How far along the curve of the hype each technology is',
    item: 'Technology radar',
    itemAbout: 'Where each technology is on the curve of the hype.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 410;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 7;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
