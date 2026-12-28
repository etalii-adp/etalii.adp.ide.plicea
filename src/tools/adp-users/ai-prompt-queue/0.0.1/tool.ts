/* A prompt queue, as the catalogue has it: one .prompts.md file of Markdown that is one queue of the prompts still to
   give an AI, shown as a designer of its entries and changed there and in its text (etalii.adp spec 111). */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'ai-prompt-queue',
  formerly: ['promptqueue'],
  label: 'Prompt queue',
  icon: 'list',
  colour: 'orange',
  stored: '.prompts.md',
  tool: 'ai-prompt-queue',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the prompt */
export const at = 171;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'library-markdown', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-filter-bar', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'ai',
  about: 'Prepare prompts for an AI, and keep track of which are done.',
  keywords: ['LLM', 'to do', 'backlog', 'agent', 'tasks', 'prompts', 'planning'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
