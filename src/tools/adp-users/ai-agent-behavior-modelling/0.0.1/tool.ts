/* Agent behavior modelling, as the catalogue has it: the diagram etalii/agent-behavior-modelling of the standalone IDE
   (etalii.adp definitions/diagrams/agent-behavior-modelling.md), with the same files: an agent's instructions as a
   behavior tree, kept in the Markdown file the agent reads, and a registration beside it that keeps only where nodes
   were dragged to. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'ai-agent-behavior-modelling',
  formerly: ['abm'],
  label: 'Agent behavior modelling',
  icon: 'behavior',
  colour: 'green',
  stored: '.behavior.md',
  tool: 'ai-agent-behavior-modelling',
  word: 'Diagram',
  files: true,
  text: true,
  areas: ['AI'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 463;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'ai',
  about: 'Draw what an AI agent does step by step, and where it checks or asks you.',
  keywords: ['agent', 'behavior tree', 'instructions', 'workflow', 'guardrails', 'skill'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
