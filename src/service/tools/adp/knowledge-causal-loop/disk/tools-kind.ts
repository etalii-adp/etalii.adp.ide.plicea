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
} as const satisfies ToolKind;
