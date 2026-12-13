/* A prompt queue, as the catalogue has it: one .prompts.md file of Markdown that is one queue of the prompts still to
   give an AI, shown as a designer of its entries and changed there and in its text (etalii.adp spec 111). */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'promptqueue',
  called: 'ai-prompt-queue',
  label: 'Prompt queue',
  icon: 'list',
  colour: 'orange',
  stored: '.prompts.md',
  tool: 'queue',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the prompt */
export const at = 171;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-collaboration', 'ide-problems', 'ide-symbols'];
