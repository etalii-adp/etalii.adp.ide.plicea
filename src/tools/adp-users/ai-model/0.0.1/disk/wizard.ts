/* What a model brings to the New Project wizard: machine learning models, with their evaluations and notebooks, in the
   AI area. */
import type { WizardPart } from '../../../../../core/platform/kind';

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
  recipes: ({ all, item, group }) => [
    {
      id: 'ai-ml',
      name: 'Machine learning models',
      area: 'AI',
      sizes: all,
      needs: ['ml'],
      about: 'Models, what they are evaluated with, and notebooks to explore in.',
      elements: [
        group('Models', ['model'], [item('First model', 'model')]),
        group('Evaluations', ['evalset'], [item('Backtest', 'evalset')]),
        group('Notebooks', ['jupyter-notebook'], [item('Exploration', 'jupyter-notebook')]),
      ],
      at: 54,
    },
  ],
} satisfies WizardPart;
