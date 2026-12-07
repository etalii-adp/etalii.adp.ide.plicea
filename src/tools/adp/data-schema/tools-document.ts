/* Designer of a data schema */
export type SchemaField = [name: string, type: string, required: boolean, constraint: string, mapsTo: string];
export interface SchemaSettings {
  format: string;
  version: string;
  compat: string;
}
export interface SchemaDocument {
  fields: SchemaField[];
  settings: SchemaSettings;
  /* the ids of the items that use it; worked out by the backend, not written */
  usedBy?: string[];
}
