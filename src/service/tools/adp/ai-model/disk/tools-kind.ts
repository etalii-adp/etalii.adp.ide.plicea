/* An AI model, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'model',
  called: 'ai-model',
  label: 'AI model',
  icon: 'chip',
  colour: 'orange',
  stored: ['model.ded', 'evaluation.yaml'],
  tool: 'form',
  word: 'Designer',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 160;
