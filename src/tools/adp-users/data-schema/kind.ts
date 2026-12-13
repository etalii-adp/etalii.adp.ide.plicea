/* A schema, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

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
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-toolbox', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-symbols', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
