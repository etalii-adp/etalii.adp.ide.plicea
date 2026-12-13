/* A prompt queue, as the catalogue has it: one .prompts.md file of Markdown that is one queue of the prompts still to
   give an AI, shown as a designer of its entries and changed there and in its text (etalii.adp spec 111). */
import type { ToolKind, ToolNeed } from '../../kind';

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
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-problems', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
