/* A Socio-technical configuration, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-socio-technical-configuration',
  label: 'Socio-technical configuration',
  icon: 'socio-technical',
  color: 'teal',
  stored: '.adp',
  tool: 'knowledge-socio-technical-configuration',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 385;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-settings' },
  { tool: 'ide-problems' },
  { tool: 'ide-symbols' },
  { tool: 'ide-links' },
  { tool: 'ide-collaboration' },
  { tool: 'ide-agent', optional: true },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'Show what technologies need around them to work, in a wheel per topic, and what the topics share.',
  keywords: [
    'socio-technical configuration',
    'socio-technical system',
    'technology assessment',
    'constructive technology assessment',
    'infrastructure',
    'regulation',
    'norms',
    'shared dependencies',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk and what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
