/* A data schema in the showcase's example data: the fields one that nobody wrote yet starts with, from
   tools-example.yaml beside this, and a schema of the examples as the project has it now. */
import type { SchemaDocument } from '../../../../../client/tools/adp/data-schema/tools-document';
import type { ToolExample } from '../../../example';

interface SchemasData {
  otherwise: SchemaDocument['fields'];
  settings: SchemaDocument['settings'];
}

export const example: ToolExample<SchemasData> = {
  unwritten: ({ item, data }) =>
    JSON.stringify({
      fields: item.fresh ? [] : data.otherwise,
      settings: data.settings,
      usedBy: [],
    } satisfies SchemaDocument),
  /* the items that use it are those that are still there */
  now(text, ask) {
    const schema = JSON.parse(text) as SchemaDocument;
    return JSON.stringify({
      ...schema,
      usedBy: (schema.usedBy ?? []).filter(id => ask.has(id)),
    } satisfies SchemaDocument);
  },
};
