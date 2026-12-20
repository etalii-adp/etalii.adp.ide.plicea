/* What an agent brings to the New Project wizard: language models and agents, with their prompts and evaluations, in
   the AI area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  options: [
    {
      question: 'ai',
      id: 'llm',
      label: 'Language models and agents',
      about: 'Agents, prompts and their evaluation',
      at: 0,
    },
  ],
  recipes: ({ all, item, group }) => [
    {
      id: 'ai-llm',
      name: 'Language models and agents',
      area: 'AI',
      sizes: all,
      needs: ['llm'],
      about: 'Agents, the prompts they work from, and the sets they are evaluated with.',
      elements: [
        group('Agents', ['agent'], [item('Assistant', 'agent')]),
        group('Prompts', ['prompt'], [item('System prompt', 'prompt')]),
        group('Evaluations', ['evalset'], [item('Golden set', 'evalset')]),
      ],
      at: 53,
    },
  ],
} satisfies WizardPart;
