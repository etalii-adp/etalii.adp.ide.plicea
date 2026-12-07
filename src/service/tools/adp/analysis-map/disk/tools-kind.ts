/* A map view, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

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
