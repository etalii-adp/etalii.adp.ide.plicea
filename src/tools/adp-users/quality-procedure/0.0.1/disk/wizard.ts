/* What a procedure brings to the New Project wizard: checks a person carries out and signs off, in the Quality area. */
import type { WizardPart } from '../../../../../core/platform/kind';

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
  recipes: ({ all, item, group }) => [
    {
      id: 'quality-validation',
      name: 'Sign-off procedures',
      area: 'Quality',
      sizes: all,
      needs: ['validation'],
      about: 'Checks a person carries out and signs off before a release.',
      elements: [group('Procedures', ['procedure'], [item('Release checklist', 'procedure')])],
      at: 59,
    },
  ],
} satisfies WizardPart;
