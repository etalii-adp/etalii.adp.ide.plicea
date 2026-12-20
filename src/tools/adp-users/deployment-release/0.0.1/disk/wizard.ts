/* What a release brings to the New Project wizard: a release pipeline that builds, verifies and deploys, in the
   Delivery area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  options: [
    { question: 'delivery', id: 'cicd', label: 'Release pipeline', about: 'Building, verifying and deploying', at: 1 },
  ],
  recipes: ({ all, item, group }) => [
    {
      id: 'delivery-cicd',
      name: 'Release pipeline',
      area: 'Delivery',
      sizes: all,
      needs: ['cicd'],
      about: 'A pipeline that builds and verifies every change, and one that deploys.',
      elements: [group('Pipelines', ['release'], [item('Build', 'release'), item('Deploy', 'release')])],
      at: 55,
    },
  ],
} satisfies WizardPart;
