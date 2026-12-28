/* A technology radar, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'gartner-technology-radar',
  formerly: ['hypecycle', 'knowledge-technology-radar'],
  label: 'Gartner technology radar',
  icon: 'hypecycle',
  colour: 'orange',
  stored: '.radar',
  also: ['.radar.yaml'],
  tool: 'gartner-technology-radar',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'hypecycle',
    option: 'Gartner technology radar',
    about: 'How far along the curve of the hype each technology is',
    item: 'Technology radar',
    itemAbout: 'Where each technology is on the curve of the hype.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 410;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 7;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'Place technologies by how far along the hype they are, and how long until they pay off.',
  keywords: ['technology assessment', 'innovation', 'trends', 'hype cycle', 'maturity', 'adoption'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs, runsOn, discovery } satisfies ToolShared;
