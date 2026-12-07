/* An entity type, as the catalogue has it. */
import type { ToolKind } from '../../../../../client/tools/kind';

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
