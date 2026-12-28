/* A cascading dependency graph, as the catalogue has it: elements whose state, green, yellow or red, is worked out from
   how many of what they depend on is red, so that what goes wrong cascades through the graph. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'knowledge-cascading-dependency-graph',
  formerly: ['cascade'],
  label: 'Cascading dependency graph',
  icon: 'cascade',
  colour: 'red',
  stored: '.adp',
  tool: 'knowledge-cascading-dependency-graph',
  word: 'Diagram',
  files: true,
  areas: ['Knowledge management'],
  offer: {
    id: 'cascade',
    option: 'Cascading dependency graph',
    about: 'When what depends on what fails',
    item: 'Failure cascade',
    itemAbout: 'What fails when what it depends on fails.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the dependency graph */
export const at = 375;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 11;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'library-shapes', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'think',
  about: 'See what else fails when something it depends on fails.',
  keywords: ['dependencies', 'impact', 'risk', 'failure', 'outage', 'resilience', 'what if'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs, runsOn, discovery } satisfies ToolShared;
