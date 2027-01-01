/* The file of a data schema, a .schema.json: its document as JSON. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { emptySchema, type SchemaDocument } from '../document';

export const form = yamlForm<SchemaDocument>({ identified: false, empty: emptySchema, json: 'only' });
