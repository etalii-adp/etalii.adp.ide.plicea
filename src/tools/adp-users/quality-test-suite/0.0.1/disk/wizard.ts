/* What a suite of tests brings to the New Project wizard: automated tests and tests end to end, in the Quality area. */
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

/* a suite with what it tries; nobody has run it yet */
const suite = (...cases: string[]): object => ({
  rows: cases.map(name => [name, 'Not run', 'QA']),
  lastRun: 'not run yet',
});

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
  recipes: ({ all, begun, group }) => [
    {
      id: 'quality-tests',
      name: 'Automated tests',
      area: 'Quality',
      sizes: all,
      needs: ['tests'],
      about: 'Suites of tests that run with every change.',
      elements: [
        group(
          'Tests',
          ['quality-test-suite'],
          [
            begun(
              'Unit tests',
              'quality-test-suite',
              suite('A task needs a title', 'A task is late once its day has passed', 'A task is finished only once'),
            ),
            begun(
              'Integration tests',
              'quality-test-suite',
              suite('A task that is added is there after a restart', 'What nobody knows is answered as not found'),
            ),
          ],
        ),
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
      elements: [
        group(
          'Tests',
          ['quality-test-suite'],
          [
            begun(
              'End-to-end tests',
              'quality-test-suite',
              suite(
                'Somebody adds a task and sees it',
                'Somebody finishes a task',
                'Somebody reads why a task is refused',
              ),
            ),
          ],
        ),
      ],
      at: 58,
    },
  ],
} satisfies WizardPart;
