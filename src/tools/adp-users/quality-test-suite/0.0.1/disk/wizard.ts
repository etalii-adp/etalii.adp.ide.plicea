/* What a suite of tests brings to the New Project wizard: automated tests and tests end to end, in the Quality area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  options: [
    {
      question: 'delivery',
      id: 'tests',
      label: 'Automated tests',
      about: 'Suites of tests that run with every change',
      at: 0,
    },
  ],
  recipes: ({ all, item, group }) => [
    {
      id: 'quality-tests',
      name: 'Automated tests',
      area: 'Quality',
      sizes: all,
      needs: ['tests'],
      about: 'Suites of tests that run with every change.',
      elements: [
        group('Tests', ['testsuite'], [item('Unit tests', 'testsuite'), item('Integration tests', 'testsuite')]),
      ],
      at: 57,
    },
    {
      id: 'quality-e2e',
      name: 'End-to-end tests',
      area: 'Quality',
      sizes: ['web', 'mobile', 'distributed', 'platform'],
      needs: ['tests'],
      about: 'Tests that use the solution as a person does.',
      elements: [group('Tests', ['testsuite'], [item('End-to-end tests', 'testsuite')])],
      at: 58,
    },
  ],
} satisfies WizardPart;
