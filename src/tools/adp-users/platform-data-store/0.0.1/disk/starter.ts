/* What a new data store starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Data store',
      [
        ['Engine', 'text', ''],
        ['Holds', 'text', ''],
        ['Owner', 'text', ''],
      ],
    ],
    [
      'Connection',
      [
        ['Address', 'mono', ''],
        ['Credentials', 'secret', ''],
      ],
    ],
    [
      'Care',
      [
        ['Backed up', 'sel', '', ['Not', 'Daily', 'Hourly', 'All the time']],
        ['Kept for', 'text', ''],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
