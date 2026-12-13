/* A map view, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'geomap',
  called: 'analysis-map',
  label: 'Map view',
  icon: 'map',
  colour: 'green',
  stored: '.gmap',
  tool: 'geomap',
  word: 'Diagram',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 150;
/* the tools it depends on, each with the versions that fit and whether it runs without it, and the libraries of its set
   it uses (src/tools/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'data-geojson', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
export const libraries = ['geo', 'graph-query'];
