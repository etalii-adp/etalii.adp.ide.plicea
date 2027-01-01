/* What a new data source starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Connection',
      [
        ['Type', 'sel', '', ['Database', 'REST API', 'GraphQL API', 'Message stream', 'File drop']],
        ['Endpoint', 'mono', ''],
        ['Schedule', 'text', ''],
        ['Credentials', 'secret', ''],
      ],
    ],
    [
      'Data',
      [
        ['Format', 'sel', '', ['JSON', 'CSV', 'XML', 'Avro', 'Parquet']],
        ['Schema', 'ref', '', ''],
        ['Feeds pipeline', 'ref', '', ''],
        ['Owner', 'text', ''],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
