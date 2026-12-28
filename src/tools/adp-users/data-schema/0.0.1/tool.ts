/* A schema, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'data-schema',
  formerly: ['schema'],
  label: 'Schema',
  icon: 'braces',
  colour: 'yellow',
  stored: '.schema.json',
  tool: 'data-schema',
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
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-toolbox', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'data',
  about: 'Describe the fields of a record, their types and where they map to.',
  keywords: ['schema', 'JSON Schema', 'fields', 'contract', 'mapping', 'format'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what Settings > Tools tags it with (src/core/platform/kind.ts, ToolShared) */
export const tag = 'showcase';

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, tag, discovery } satisfies ToolShared;
