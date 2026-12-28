/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. OSM Overpass
   has no kind, no document and no view (Peter's ask, 2026-12-18): it offers the agent one function, overpass_query,
   which asks the Overpass API of OpenStreetMap, trying the endpoints its settings list in their order until one
   answers. Its settings panel (Settings > Tools, under its row) lists the endpoints, each with a token and parameters of
   its own, and the User-Agent it is asked with. */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* what its settings are kept under and its functions begin with, and what Settings > Tools call it */
export const named = {
  name: 'data-gis-osm-overpass',
  formerly: ['overpass'],
  says: 'overpass',
  label: 'OSM Overpass',
} as const satisfies ToolNamed;

/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what its service reaches beyond the project (ide-io): the hosts of the endpoints it comes with (endpoints.ts,
   DEFAULT_ENDPOINTS), and those a person or the host instance lists in its settings */
export const io = {
  hosts: ['overpass-api.de', 'overpass.private.coffee', 'maps.mail.ru', 'overpass.openstreetmap.ru'],
  configuredHosts: true,
} as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'map',
  about: 'Let the agent look up places in OpenStreetMap.',
  keywords: ['map', 'GIS', 'OpenStreetMap', 'search', 'places', 'agent', 'geography'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): it asks the Overpass endpoints, which a browser's tools
   cannot reach */
export const runsOn = ['local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, runsOn, discovery } satisfies ToolShared;
