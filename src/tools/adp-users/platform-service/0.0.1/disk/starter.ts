/* What a new platform service starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Service',
      [
        ['For', 'text', ''],
        ['Provider', 'text', ''],
        ['Size to start with', 'text', ''],
        ['Owner', 'text', ''],
      ],
    ],
    [
      'Use',
      [
        ['Address', 'mono', ''],
        ['Credentials', 'secret', ''],
        ['Environment', 'ref', '', ''],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
