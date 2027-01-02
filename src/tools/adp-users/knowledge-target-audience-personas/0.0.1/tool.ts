/* A Target audience personas diagram, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-target-audience-personas',
  label: 'Target audience personas diagram',
  icon: 'personas',
  color: 'purple',
  stored: '.adp',
  tool: 'knowledge-target-audience-personas',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 382;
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
  about: 'Describe who you make something for, and what each of them thinks of it, by exactly the entries you need.',
  keywords: [
    'persona',
    'target audience',
    'target group',
    'stakeholders',
    'opinions',
    'user research',
    'customers',
    'marketing',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk and what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
