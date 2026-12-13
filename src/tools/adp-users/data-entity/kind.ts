/* An entity type, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'entity',
  called: 'data-entity',
  label: 'Entity type',
  icon: 'shapes',
  colour: 'purple',
  stored: '@',
  tool: 'entity',
  word: 'Designer',
  options: {
    'attribute-types': [
      'text',
      'int',
      'decimal',
      'date',
      'datetime',
      'boolean',
      'enum',
      'geo',
      'kV',
      'A',
      'kVA',
      'EUR',
    ],
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 80;
/* the tools it depends on, each with the versions that fit and whether it runs without it, and the libraries of its set
   it uses (src/tools/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'data-ontology', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-toolbox', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
