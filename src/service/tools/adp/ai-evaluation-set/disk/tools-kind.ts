/* An evaluation set, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'evalset',
  called: 'ai-evaluation-set',
  label: 'Evaluation set',
  icon: 'beaker',
  colour: 'orange',
  stored: '.eval.jsonl',
  tool: 'check',
  word: 'Designer',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 190;
