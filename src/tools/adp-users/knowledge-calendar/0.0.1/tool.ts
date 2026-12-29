/* A calendar, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-calendar',
  label: 'Calendar',
  icon: 'calendar',
  colour: 'teal',
  stored: '.xcl',
  tool: 'knowledge-calendar',
  word: 'Designer',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 377;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-settings' },
  { tool: 'ide-properties' },
  { tool: 'ide-problems' },
  { tool: 'ide-symbols' },
  { tool: 'ide-links' },
  { tool: 'ide-collaboration' },
  { tool: 'ide-agent', optional: true },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'specify',
  about: 'Plan what happens when, by the year, the month, the week or the day, with entries that recur.',
  keywords: ['calendar', 'agenda', 'appointment', 'meeting', 'schedule', 'recurring', 'event', 'planning'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk and what a new
   item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
