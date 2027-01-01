/* What a new component starts with: the settings one usually has, each still to be filled in, and with what can be chosen where that is known. */
import type { FormDocument } from '../../../../base/library-designers/0.0.1/disk/public';

export const newExampleFile = (): FormDocument => ({
  sections: [
    [
      'Component',
      [
        ['Name', 'text', ''],
        ['Slots', 'chips', []],
        ['Accepts data binding', 'tog', false],
      ],
    ],
    [
      'Variants',
      [
        ['Sizes', 'chips', []],
        ['Themes', 'chips', ['Light', 'Dark']],
      ],
    ],
  ],
});

/* and the same where the agent adds it, which fills it in or takes away what it does not need */
export const newEmptyFile = newExampleFile;
