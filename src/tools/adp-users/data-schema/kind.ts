/* A schema, as the catalogue has it. */
import type { ToolKind } from '../../kind';

export const kind = {
  name: 'schema',
  called: 'data-schema',
  label: 'Schema',
  icon: 'braces',
  colour: 'yellow',
  stored: '.schema.json',
  tool: 'schema',
  word: 'Designer',
  options: {
    'field-types': ['string', 'int', 'decimal', 'boolean', 'date', 'datetime', 'enum', 'object', 'array'],
    'schema-formats': ['JSON', 'Avro', 'Parquet', 'CSV'],
    'schema-compatibility': ['Backward', 'Forward', 'Full', 'None'],
  },
  shownFromText: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 70;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = ['ide-shell', 'ide-hierarchy', 'ide-toolbox', 'ide-symbols'];
