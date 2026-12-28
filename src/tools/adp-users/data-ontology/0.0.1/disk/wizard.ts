/* What an ontology brings to the New Project wizard: the domain model of a large solution, in the Data area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
export const wizard = {
  recipes: ({ large, item, group }) => [
    {
      id: 'data-model',
      name: 'Domain model',
      area: 'Data',
      sizes: large,
      needs: [],
      about: 'An ontology of what the solution is about, which its data, pages and models refer to.',
      elements: [item('Domain model', 'data-ontology'), group('Vocabularies', ['data-vocabulary'])],
      at: 34,
    },
  ],
} satisfies WizardPart;
