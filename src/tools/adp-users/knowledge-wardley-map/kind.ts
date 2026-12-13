/* A Wardley map, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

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

/* where it stands in the catalogue, among the kinds of its set */
export const at = 430;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 8;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
