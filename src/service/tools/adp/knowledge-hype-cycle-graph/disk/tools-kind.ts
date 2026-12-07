/* A Gartner hype cycle graph, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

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
