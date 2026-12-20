/* What an environment brings to the New Project wizard: where a solution runs before and after it is released, in
   the Delivery area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  options: [
    {
      question: 'delivery',
      id: 'environments',
      label: 'Environments',
      about: 'Development, staging and production',
      at: 2,
    },
  ],
  recipes: ({ all, item, group }) => [
    {
      id: 'delivery-environments',
      name: 'Environments',
      area: 'Delivery',
      sizes: all,
      needs: ['environments'],
      about: 'Where the solution runs before and after it is released.',
      elements: [
        group(
          'Environments',
          ['environment'],
          [item('Development', 'environment'), item('Staging', 'environment'), item('Production', 'environment')],
        ),
      ],
      at: 56,
    },
  ],
} satisfies WizardPart;
