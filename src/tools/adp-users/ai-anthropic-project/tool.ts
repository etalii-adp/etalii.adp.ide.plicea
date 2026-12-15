/* A Claude project, as the catalogue has it: one .claude-project.yaml file that names the Claude project it shows,
   chosen in the Properties, and shown as a designer of the project's threads and conversations. A new one names none,
   and shows nothing until one is chosen. What the project holds is read from Anthropic with the API key of the tool's
   settings panel, and kept in the program's data folder, never in the project. */
import type { ToolKind, ToolNeed, ToolShared } from '../../kind';

export const kind = {
  name: 'claudeproject',
  called: 'ai-anthropic-project',
  label: 'Claude Project Viewer',
  icon: 'chat',
  colour: 'orange',
  stored: '.claude-project.yaml',
  tool: 'claudeproject',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the prompt queue */
export const at = 172;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs } satisfies ToolShared;
