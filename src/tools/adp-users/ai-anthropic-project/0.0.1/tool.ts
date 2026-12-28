/* A Claude project, as the catalogue has it: one .claude-project.yaml file that names the Claude project it shows,
   chosen in the Properties, and shown as a designer of the project's threads and conversations. A new one names none,
   and shows nothing until one is chosen. What the project holds is read from Anthropic with the API key of the tool's
   settings panel, and kept in the program's data folder, never in the project. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'ai-anthropic-project',
  formerly: ['claudeproject'],
  label: 'Claude project viewer',
  icon: 'chat',
  colour: 'orange',
  stored: '.claude-project.yaml',
  tool: 'ai-anthropic-project',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the prompt queue */
export const at = 172;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-markdown', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-filter-bar', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what its service reaches beyond the project (ide-io): Anthropic, for the Compliance API, Managed Agents and the plan
   usage, and the claude command, to send a message into a local Claude Code session (etalii.adp spec 119, FR-010) */
export const io = { hosts: ['api.anthropic.com'], commands: ['claude'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'ai',
  about: 'Read what was asked of Claude in a project, and what it did.',
  keywords: ['Claude', 'Anthropic', 'Claude Code', 'conversations', 'sessions', 'usage', 'history'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): it reads Claude sessions from this computer or from Anthropic,
   which a browser reaches neither of */
export const runsOn = ['local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
