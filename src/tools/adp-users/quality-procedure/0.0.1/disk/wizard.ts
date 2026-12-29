/* What a procedure brings to the New Project wizard: checks a person carries out and signs off, in the Quality area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
export const wizard = {
  options: [
    {
      question: 'delivery',
      id: 'validation',
      label: 'Sign-off procedures',
      about: 'Checks a person carries out and signs off',
      at: 4,
    },
  ],
  recipes: ({ all, begun, group }) => [
    {
      id: 'quality-validation',
      name: 'Sign-off procedures',
      area: 'Quality',
      sizes: all,
      needs: ['validation'],
      about: 'Checks a person carries out and signs off before a release.',
      elements: [
        group(
          'Procedures',
          ['quality-procedure'],
          [
            begun('Release checklist', 'quality-procedure', {
              rows: [
                ['Every test passes on what is released', 'Not run', 'Development'],
                ['The API answers as its REST client expects, on staging', 'Not run', 'QA'],
                ['The database has a backup of today', 'Not run', 'Operations'],
                ['The way back to the version before is known', 'Not run', 'Operations'],
                ['Sign off', 'Not run', 'Release manager'],
              ],
              lastRun: 'not run yet',
            }),
          ],
        ),
      ],
      at: 59,
    },
  ],
} satisfies WizardPart;
