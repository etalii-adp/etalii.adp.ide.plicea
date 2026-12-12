/* A prompt, as the catalogue has it. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'prompt',
  called: 'ai-prompt',
  label: 'Prompt',
  icon: 'chat',
  colour: 'orange',
  stored: '.prompt.md',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 170;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell'];
