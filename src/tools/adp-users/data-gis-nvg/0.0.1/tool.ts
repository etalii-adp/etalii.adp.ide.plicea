/* NATO Vector Graphics data, as the catalogue has it (etalii.adp spec 117): one .nvg file of NVG XML, an overlay of
   military symbols and shapes on a map, read with where each element is in the text and checked against the schema of
   its NVG version. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-gis-nvg',
  formerly: ['nvg'],
  label: 'NATO Vector Graphics data',
  icon: 'flag',
  colour: 'olive',
  stored: '.nvg',
  tool: 'data-gis-nvg',
  word: 'Designer',
  files: true,
  text: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside GeoJSON data */
export const at = 141;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-geo', range: '>=0.0.1 <1.0.0' },
  { tool: 'data-gis-geojson', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-mil-sym', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-xsd', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'map',
  about: 'Draw military symbols, areas and lines on a map.',
  keywords: ['map', 'GIS', 'NATO', 'NVG', 'APP-6', 'military symbols', 'overlay', 'defense'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
