/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Geo is what every
   map draws with: GeoJSON itself, the arithmetic of a map, its base layers, drawing on a map, the map and the sheet of a
   feature. It has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that draw maps
   depend on it as on any tool, and take its public faces from the version of it that runs (src/core/loader/loaded.ts,
   lendFaces). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the map draws with the IDE's symbols */
export const needs = [{ tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' }] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Geo library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The maps every map tool draws with.',
  keywords: ['library', 'map', 'GIS', 'GeoJSON'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
