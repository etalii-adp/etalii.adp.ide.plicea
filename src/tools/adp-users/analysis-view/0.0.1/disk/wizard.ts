/* What a view of analysis brings to the New Project wizard: views, queries and notebooks on the data of a lakehouse,
   in the Analysis area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  recipes: ({ item, group }) => [
    {
      id: 'analysis',
      name: 'Analysis views',
      area: 'Analysis',
      sizes: ['platform'],
      needs: ['lakehouse'],
      about: 'Views, queries and notebooks on the data of the lakehouse.',
      elements: [
        group('Views', ['dashboard'], [item('Overview', 'dashboard')]),
        group('Queries', ['code']),
        group('Notebooks', ['jupyter-notebook']),
      ],
      at: 35,
    },
  ],
} satisfies WizardPart;
