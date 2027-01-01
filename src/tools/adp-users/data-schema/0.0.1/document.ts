/* The document of a data schema: its fields, each with what it maps to in the ontology, and its settings. It is what its
   .schema.json holds. */
export const FIELD_TYPES = [
  'string',
  'int',
  'decimal',
  'boolean',
  'date',
  'datetime',
  'enum',
  'object',
  'array',
] as const;
export const FORMATS = ['JSON', 'Avro', 'Parquet', 'CSV'] as const;
export const COMPATIBILITIES = ['Backward', 'Forward', 'Full', 'None'] as const;

export type SchemaField = [name: string, type: string, required: boolean, constraint: string, mapsTo: string];
export interface SchemaSettings {
  format: string;
  version: string;
  compat: string;
}
export interface SchemaDocument {
  fields: SchemaField[];
  settings: SchemaSettings;
  /* the ids of the items that use it, where the file says so */
  usedBy?: string[];
}
export const emptySchema = (): SchemaDocument => ({
  fields: [],
  settings: { format: 'JSON', version: '1', compat: 'Backward' },
});
