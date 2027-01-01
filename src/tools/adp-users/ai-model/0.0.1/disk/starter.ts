/* What a new AI model starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Model',
      [
        ['Base model', 'text', ''],
        ['Target', 'text', ''],
        ['Training data', 'ref', '', ''],
      ],
    ],
    [
      'Quality',
      [
        ['Evaluation set', 'ref', '', ''],
        ['Accept when the error is below', 'num', ''],
        ['Retrain', 'sel', '', ['Never', 'Daily', 'Weekly', 'Monthly', 'When it gets worse']],
      ],
    ],
    [
      'Serving',
      [
        ['Environment', 'ref', '', ''],
        ['Explain predictions', 'tog', false],
        ['Log inputs for audit', 'tog', false],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
