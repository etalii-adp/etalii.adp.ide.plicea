/* What a release brings to the New Project wizard: a release pipeline that builds, verifies and deploys, in the
   Delivery area. */
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

/* a pipeline of stages, each after the one before */
const pipeline = (...stages: ReadonlyArray<readonly [name: string, type: 'Stage' | 'Test' | 'Deploy']>): object => ({
  nodes: stages.map(([n, t], x) => ({ n, t, x, y: 0 })),
  edges: stages.slice(1).map((_, at) => [at, at + 1]),
});

export const wizard = {
  options: [
    { question: 'delivery', id: 'cicd', label: 'Release pipeline', about: 'Building, verifying and deploying', at: 1 },
  ],
  recipes: ({ all, begun, group }) => [
    {
      id: 'delivery-cicd',
      name: 'Release pipeline',
      area: 'Delivery',
      sizes: all,
      needs: ['cicd'],
      about: 'A pipeline that builds and verifies every change, and one that deploys.',
      elements: [
        group(
          'Pipelines',
          ['deployment-release'],
          [
            begun(
              'Build',
              'deployment-release',
              pipeline(
                ['Check out', 'Stage'],
                ['Build every project', 'Stage'],
                ['Run the tests', 'Test'],
                ['Make the image', 'Stage'],
                ['Publish the image', 'Deploy'],
              ),
            ),
            begun(
              'Deploy',
              'deployment-release',
              pipeline(
                ['Put it on staging', 'Deploy'],
                ['Ask /health', 'Test'],
                ['Try the API', 'Test'],
                ['Approve', 'Stage'],
                ['Put it in production', 'Deploy'],
              ),
            ),
          ],
        ),
      ],
      at: 55,
    },
  ],
} satisfies WizardPart;
