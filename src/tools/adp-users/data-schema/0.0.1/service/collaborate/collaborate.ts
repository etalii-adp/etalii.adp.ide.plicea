/* How a data schema is shared by a collaboration (etalii.adp spec 102): each field and each setting an object of its own,
   so that two people who change two of them keep both changes. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form as file } from '../../disk/disk';
import { emptySchema, type SchemaDocument, type SchemaField } from '../../document';

const isSchema = (value: unknown): value is SchemaDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as SchemaDocument).fields) &&
  typeof (value as SchemaDocument).settings === 'object';

export const form: Sharing = kit =>
  kit.partsForm<SchemaDocument>({
    kind: 'data-schema',
    fileKind: 'adp/data-schema@0.0.1',
    called: 'Schema',
    isDocument: isSchema,
    empty: emptySchema,
    partsOf: ({ fields, settings, usedBy }) => {
      const seen = new Map<string, number>();
      return [
        ...fields.map(value => {
          const times = (seen.get(value[0]) ?? 0) + 1;
          seen.set(value[0], times);
          return { list: 'fields', key: times === 1 ? value[0] : `${value[0]}#${times}`, value };
        }),
        ...Object.entries(settings).map(([key, value]: [string, unknown]) => ({ list: 'settings', key, value })),
        ...(usedBy ? [{ list: '', key: 'usedBy', value: usedBy }] : []),
      ];
    },
    docOf: parts => {
      const used = parts.find(part => !part.list && part.key === 'usedBy')?.value as string[] | undefined;
      return {
        fields: parts.filter(part => part.list === 'fields').map(part => part.value as SchemaField),
        settings: {
          ...emptySchema().settings,
          ...Object.fromEntries(
            parts.filter(part => part.list === 'settings').map(part => [part.key, part.value as string]),
          ),
        },
        ...(used ? { usedBy: used } : {}),
      };
    },
    text: file.text,
  });
