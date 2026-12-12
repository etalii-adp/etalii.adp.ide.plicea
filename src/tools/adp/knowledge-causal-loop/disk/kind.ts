/* A causal loop diagram, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'causalloop',
  called: 'knowledge-causal-loop',
  label: 'Causal loop diagram',
  icon: 'causalloop',
  colour: 'red',
  stored: '.cld',
  tool: 'loops',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'causalloop',
    option: 'Causal loop diagram',
    about: 'What drives what, and the loops that makes',
    item: 'Causal loops',
    itemAbout: 'A diagram of what drives what.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 440;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 9;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-properties', 'ide-problems', 'ide-collaboration', 'ide-agent'];
