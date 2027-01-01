/* What a new message channel starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Channel',
      [
        ['Topic or queue', 'mono', ''],
        ['Address', 'mono', ''],
        ['Credentials', 'secret', ''],
        ['Sent by', 'chips', []],
        ['Heard by', 'chips', []],
      ],
    ],
    [
      'Messages',
      [
        ['Format', 'sel', 'JSON', ['JSON', 'Avro', 'Protobuf', 'XML', 'Text']],
        ['Types', 'chips', []],
        ['Schema', 'ref', '', ''],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
