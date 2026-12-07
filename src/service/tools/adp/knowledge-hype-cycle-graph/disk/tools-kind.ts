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
} as const satisfies ToolKind;
