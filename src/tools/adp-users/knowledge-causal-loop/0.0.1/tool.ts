/* A causal loop diagram, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-causal-loop',
  formerly: ['causalloop'],
  label: 'Causal loop diagram',
  icon: 'causalloop',
  colour: 'red',
  stored: '.cld',
  tool: 'knowledge-causal-loop',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'causalloop',
    option: 'Causal loop diagram',
    about: 'What drives what, and the loops that makes',
    item: 'Causal loops',
    itemAbout: 'A diagram of what drives what.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 440;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 9;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'Show what drives what, and which loops strengthen or dampen a change.',
  keywords: ['systems thinking', 'feedback', 'cause and effect', 'root cause', 'loops', 'policy', 'dynamics'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs, runsOn, discovery } satisfies ToolShared;
