/* What a new environment starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Environment',
      [
        ['Region', 'text', ''],
        ['Tier', 'sel', '', ['Development', 'Test', 'Staging', 'Production']],
        ['Replicas', 'num', '1'],
        ['Address', 'mono', ''],
      ],
    ],
    [
      'Release',
      [
        ['Deployed by', 'ref', '', ''],
        ['Approval needed', 'tog', false],
        ['Secrets vault', 'secret', ''],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
