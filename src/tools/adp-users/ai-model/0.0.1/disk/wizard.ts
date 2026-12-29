/* What a model brings to the New Project wizard: machine learning models, with their evaluations and notebooks, in the
   AI area. */

import type { WizardPart } from '../../../../../core/platform/kind/wizard';
export const wizard = {
  options: [
    {
      question: 'ai',
      id: 'ml',
      label: 'Machine learning models',
      about: 'Models that are trained and evaluated',
      at: 1,
    },
  ],
  recipes: ({ all, item, begun, group }) => [
    {
      id: 'ai-ml',
      name: 'Machine learning models',
      area: 'AI',
      sizes: all,
      needs: ['ml'],
      about: 'Models, what they are evaluated with, and notebooks to explore in.',
      elements: [
        group(
          'Models',
          ['ai-model'],
          [
            begun('First model', 'ai-model', {
              sections: [
                [
                  'Model',
                  [
                    ['Predicts', 'text', 'Whether a task will be late'],
                    ['Learns from', 'text', 'The tasks that are done, with the day each was due'],
                    ['Kind', 'sel', 'Classification'],
                  ],
                ],
                [
                  'Evaluation',
                  [
                    ['Has to do better than', 'text', 'Saying that no task will be late'],
                    ['Measured by', 'text', 'The late tasks it found, and the ones it called late and were not'],
                  ],
                ],
              ],
            }),
          ],
        ),
        group(
          'Evaluations',
          ['ai-evaluation-set'],
          [
            begun('Backtest', 'ai-evaluation-set', {
              rows: [
                ['The last month, learned from the months before', 'Not run', 'Data science'],
                ['Tasks without a day', 'Not run', 'Data science'],
              ],
              lastRun: 'not run yet',
            }),
          ],
        ),
        group(
          'Notebooks',
          ['science-computation-jupyter-notebook'],
          [item('Exploration', 'science-computation-jupyter-notebook')],
        ),
      ],
      at: 54,
    },
  ],
} satisfies WizardPart;
