/* A mind map, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'mindmap',
  called: 'knowledge-mind-map',
  label: 'Mind map',
  icon: 'mindmap',
  colour: 'purple',
  stored: '.mm',
  tool: 'mind',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'mindmap',
    option: 'Mind map diagram',
    about: 'Ideas that branch out from one topic',
    item: 'Mind map',
    itemAbout: 'A mind map to collect ideas in, around one topic.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 350;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 1;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-agent', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
