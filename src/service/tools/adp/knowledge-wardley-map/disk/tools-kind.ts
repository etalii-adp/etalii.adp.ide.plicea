/* A Wardley map, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

export const kind = {
  name: 'wardley',
  called: 'knowledge-wardley-map',
  label: 'Wardley map',
  icon: 'wardley',
  colour: 'green',
  stored: '.owm',
  tool: 'wardley',
  word: 'Diagram',
  areas: ['Knowledge management'],
  offer: {
    id: 'wardley',
    option: 'Wardley map',
    about: 'A value chain, by how evolved each part of it is',
    item: 'Wardley map',
    itemAbout: 'A map of the value chain and how evolved its parts are.',
  },
} as const satisfies ToolKind;
