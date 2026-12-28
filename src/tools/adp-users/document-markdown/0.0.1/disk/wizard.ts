/* What a Markdown document brings to the New Project wizard: the documentation a newcomer reads first, and runbooks,
   in the Documentation area. */
import { present } from '../../../../../core/platform/present';
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const textOf = (path: string): string => present(texts[path], path);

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
  recipes: ({ backed, large, begun, group }) => [
    {
      id: 'docs-console',
      name: 'Documentation',
      area: 'Documentation',
      sizes: ['console'],
      needs: ['docs'],
      about: 'What a newcomer reads first: how the tool is put together, and how to run it.',
      elements: [
        begun('Architecture', 'document-markdown', textOf('console/architecture.md')),
        begun('Getting started', 'document-markdown', textOf('console/getting-started.md')),
        group('Decisions', ['document-markdown']),
      ],
      at: 60,
    },
    {
      id: 'docs',
      name: 'Documentation',
      area: 'Documentation',
      sizes: backed,
      needs: ['docs'],
      about: 'What a newcomer reads first, and why things are as they are.',
      elements: [
        begun('Architecture', 'document-markdown', textOf('docs/architecture.md')),
        begun('Getting started', 'document-markdown', textOf('docs/getting-started.md')),
        group(
          'Decisions',
          ['document-markdown'],
          [begun('The rules are apart from HTTP and the database', 'document-markdown', textOf('docs/rules-apart.md'))],
        ),
      ],
      at: 60,
    },
    {
      id: 'docs-runbooks',
      name: 'Runbooks',
      area: 'Documentation',
      sizes: large,
      needs: ['docs'],
      about: 'What to do when something fails in production.',
      elements: [
        group(
          'Runbooks',
          ['document-markdown'],
          [begun('The service does not answer', 'document-markdown', textOf('docs/service-down.md'))],
        ),
      ],
      at: 61,
    },
  ],
} satisfies WizardPart;
