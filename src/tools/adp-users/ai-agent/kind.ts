/* An agent, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'agent',
  called: 'ai-agent',
  label: 'Agent',
  icon: 'bot',
  colour: 'orange',
  stored: ['agent.ded', 'instructions.md', 'tools.yaml'],
  tool: 'form',
  word: 'Designer',
  shownFromText: true,
  holdsFiles: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 180;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-symbols'];
