/* What a report brings to the New Project wizard: reports, queries and notebooks on the data of a lakehouse, in the
   Analysis area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
export const wizard = {
  recipes: ({ item, group }) => [
    {
      id: 'analysis',
      name: 'Reports',
      area: 'Analysis',
      sizes: ['platform'],
      needs: ['lakehouse'],
      about: 'Reports, queries and notebooks on the data of the lakehouse.',
      elements: [
        group('Reports', ['reporting-rdl', 'reporting-jrxml'], [item('Overview', 'reporting-rdl')]),
        group('Queries', ['data-query-sql']),
        group('Notebooks', ['science-computation-jupyter-notebook']),
      ],
      at: 35,
    },
  ],
} satisfies WizardPart;
