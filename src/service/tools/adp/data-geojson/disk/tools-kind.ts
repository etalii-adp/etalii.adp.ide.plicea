/* GeoJSON data, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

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
