/* A prompt, as the catalogue has it. */
import type { ToolKind } from '../../../../../tools/kind';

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
