/* The Tool builder: a tool with which tools of Plicea are made (Peter, 2026-12-27: "Create a tool called Tool builder").
   Its <toolname>.adpt file (ADP Tool) says what a tool is and what it is applied to, the tool's code is beside it in
   <tool>/<version>/, and the agent writes, checks, tests, builds and loads that code with the functions of its
   service. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'ide-tool-builder',
  formerly: ['toolbuilder'],
  label: 'Tool builder',
  icon: 'hammer',
  colour: 'orange',
  stored: '.adpt',
  tool: 'ide-tool-builder',
  word: 'Designer',
  files: true,
  everywhere: true,
  adopts: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 548;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Make a tool of your own for Plicea, or a version of one that is there, with the agent.',
  keywords: ['plug-in', 'extension', 'add-on', 'custom tool', 'diagram', 'designer', 'editor', 'agent'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): online it checks and builds a tool, and runs none of its code */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk and what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
