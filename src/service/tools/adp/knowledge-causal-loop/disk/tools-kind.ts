/* A causal loop diagram, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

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
