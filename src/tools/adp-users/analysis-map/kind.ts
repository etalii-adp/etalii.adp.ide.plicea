/* A map view, as the catalogue has it. */
import type { ToolKind } from '../../kind';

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
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = [
  'data-geojson',
  'geo',
  'graph-query',
  'ide-shell',
  'ide-hierarchy',
  'ide-collaboration',
  'ide-problems',
  'ide-agent',
  'ide-symbols',
];
