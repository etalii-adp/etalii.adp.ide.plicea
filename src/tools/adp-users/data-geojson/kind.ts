/* GeoJSON data, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'geodata',
  called: 'data-geojson',
  label: 'GeoJSON data',
  icon: 'pin',
  colour: 'teal',
  stored: '.geojson',
  tool: 'geodata',
  word: 'Designer',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 140;
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = ['geo', 'ide-shell', 'ide-hierarchy', 'ide-collaboration', 'ide-agent', 'ide-symbols'];
