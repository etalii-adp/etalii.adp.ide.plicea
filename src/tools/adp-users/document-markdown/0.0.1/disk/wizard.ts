/* What a Markdown document brings to the New Project wizard: the documentation a newcomer reads first, and runbooks,
   in the Documentation area. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  options: [
    {
      question: 'delivery',
      id: 'docs',
      label: 'Documentation',
      about: 'Architecture, getting started and decisions',
      at: 3,
    },
  ],
  recipes: ({ all, large, item, group }) => [
    {
      id: 'docs',
      name: 'Documentation',
      area: 'Documentation',
      sizes: all,
      needs: ['docs'],
      about: 'What a newcomer reads first, and why things are as they are.',
      elements: [item('Architecture', 'doc'), item('Getting started', 'doc'), group('Decisions', ['doc'])],
      at: 60,
    },
    {
      id: 'docs-runbooks',
      name: 'Runbooks',
      area: 'Documentation',
      sizes: large,
      needs: ['docs'],
      about: 'What to do when something fails in production.',
      elements: [group('Runbooks', ['doc'])],
      at: 61,
    },
  ],
} satisfies WizardPart;
