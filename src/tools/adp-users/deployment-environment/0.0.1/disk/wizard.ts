/* What an environment brings to the New Project wizard: where a solution runs before and after it is released, in
   the Delivery area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
const environment = (address: string, copies: string, approval: boolean, keeps: string): object => ({
  sections: [
    [
      'Environment',
      [
        ['Address', 'mono', address],
        ['Copies of the service', 'num', copies],
        ['Data', 'text', keeps],
      ],
    ],
    ['Release', [['Approval needed', 'tog', approval]]],
  ],
});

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
  recipes: ({ all, begun, group }) => [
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
          ['deployment-environment'],
          [
            begun(
              'Development',
              'deployment-environment',
              environment('http://localhost', '1', false, 'Three samples, on your own computer'),
            ),
            begun(
              'Staging',
              'deployment-environment',
              environment('https://staging.example.com', '1', false, 'Made up, and as much as in production'),
            ),
            begun(
              'Production',
              'deployment-environment',
              environment('https://www.example.com', '2', true, 'Real, with a backup every night'),
            ),
          ],
        ),
      ],
      at: 56,
    },
  ],
} satisfies WizardPart;
