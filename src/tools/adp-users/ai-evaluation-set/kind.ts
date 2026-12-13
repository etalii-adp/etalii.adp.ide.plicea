/* An evaluation set, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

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
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
