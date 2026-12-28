/* A knowledge table, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-designer',
  formerly: ['knowledgetable'],
  label: 'Knowledge table',
  icon: 'sheet',
  colour: 'yellow',
  stored: '.adp',
  tool: 'knowledge-designer',
  word: 'Designer',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'designer',
    option: 'Knowledge designer',
    about: 'Tables of what is known, with typed properties, views and relations',
    item: 'Knowledge',
    itemAbout: 'A table of what is known, to add properties and views to.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 390;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 4;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-filter-bar', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Keep what you know in tables, with views that filter, sort and group.',
  keywords: ['table', 'database', 'spreadsheet', 'list', 'records', 'relations', 'Notion', 'inventory'],
  usual: true,
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs, runsOn, discovery } satisfies ToolShared;
