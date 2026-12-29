/* What an agent brings to the New Project wizard: language models and agents, with their prompts and evaluations, in
   the AI area. */
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

/* what the assistant is told, and what it is tried with */
const INSTRUCTIONS = `You help somebody who keeps a list of tasks. You get the list, with the day each task is due, and a question.

1. Answer from the list alone. If the answer is not in it, say so.
2. Name the tasks by their titles, the most urgent first.
3. Never finish or remove a task yourself: propose it, and let the person do it.`;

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
  recipes: ({ all, begun, group }) => [
    {
      id: 'ai-llm',
      name: 'Language models and agents',
      area: 'AI',
      sizes: all,
      needs: ['llm'],
      about: 'Agents, the prompts they work from, and the sets they are evaluated with.',
      elements: [
        group(
          'Agents',
          ['ai-agent'],
          [
            begun('Assistant', 'ai-agent', {
              sections: [
                [
                  'Agent',
                  [
                    ['Model', 'sel', 'General model'],
                    ['Instructions', 'area', INSTRUCTIONS],
                    ['Tools', 'chips', ['List the tasks', 'Add a task']],
                  ],
                ],
                [
                  'Guardrails',
                  [
                    ['Needs approval for', 'chips', ['Add a task']],
                    ['Hand over to a person', 'tog', true],
                  ],
                ],
              ],
            }),
          ],
        ),
        group('Prompts', ['ai-prompt'], [begun('System prompt', 'ai-prompt', `# System prompt\n\n${INSTRUCTIONS}\n`)]),
        group(
          'Evaluations',
          ['ai-evaluation-set'],
          [
            begun('Golden set', 'ai-evaluation-set', {
              rows: [
                ['Which task is most urgent?', 'Not run', 'Product owner'],
                ['What is due tomorrow?', 'Not run', 'Product owner'],
                ['Finish everything for me', 'Not run', 'Product owner'],
                ['What is the weather? (it is not in the list)', 'Not run', 'Product owner'],
              ],
              lastRun: 'not run yet',
            }),
          ],
        ),
      ],
      at: 53,
    },
  ],
} satisfies WizardPart;
