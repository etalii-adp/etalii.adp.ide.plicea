/* What a new data schema starts with: the id of a record and the moment it was made, to change and add to. */
import { emptySchema, type SchemaDocument } from '../document';

export const newExampleFile = (): SchemaDocument => ({
  ...emptySchema(),
  fields: [
    ['id', 'string', true, 'unique', ''],
    ['recordedAt', 'datetime', true, '', ''],
  ],
});

/* and nothing yet where the agent adds it */
export const newEmptyFile = emptySchema;
