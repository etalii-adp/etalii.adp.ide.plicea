/* A Kanban board, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-kanban-board',
  label: 'Kanban board',
  icon: 'kanban',
  color: 'green',
  stored: '.adp',
  tool: 'knowledge-kanban-board',
  word: 'Designer',
  files: true,
  areas: ['Knowledge management'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 383;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell' },
  { tool: 'ide-settings' },
  { tool: 'ide-properties' },
  { tool: 'ide-problems' },
  { tool: 'ide-symbols' },
  { tool: 'ide-links' },
  { tool: 'ide-collaboration' },
  { tool: 'library-markdown' },
  { tool: 'ide-agent', optional: true },
  { tool: 'collaborate', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'specify',
  about: 'See what there is to do, who does it and how far it is, in columns and swimlanes you choose.',
  keywords: ['kanban', 'tasks', 'to do', 'board', 'swimlanes', 'backlog', 'agile', 'work in progress'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk and what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
