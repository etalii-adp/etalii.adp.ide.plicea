/* An entity type, as the catalogue has it. */
import type { ToolKind } from '../../kind';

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
/* the tools it is made of, which it is taken away with, and the libraries of its set it uses (test/tools/removable.mjs) */
export const needs = ['data-ontology', 'ide-shell', 'ide-hierarchy', 'ide-toolbox', 'ide-symbols'];
