/* A Gartner hype cycle graph, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'hypegraph',
  called: 'knowledge-hype-cycle-graph',
  label: 'Gartner hype cycle graph',
  icon: 'hypegraph',
  colour: 'orange',
  stored: '.ghg',
  tool: 'hypegraph',
  word: 'Diagram',
  areas: ['Knowledge management'],
  offer: {
    id: 'hypegraph',
    option: 'Gartner hype cycle graph',
    about: 'Each technology as a bar over time, in the phases of its hype',
    item: 'Hype cycle graph',
    itemAbout: 'The technologies that matter here, over time.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 420;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 6;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
