/* What a new agent starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Agent',
      [
        ['Model', 'text', ''],
        ['Instructions', 'area', ''],
        ['Tools', 'chips', []],
      ],
    ],
    [
      'Guardrails',
      [
        ['Needs approval for', 'chips', []],
        ['Evaluation set', 'ref', '', ''],
        ['Hand over to a person', 'tog', true],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
