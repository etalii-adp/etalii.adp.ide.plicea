/* What Python brings to the New Project wizard: the language, how its projects and files are named, and which kinds
   they are of. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  languages: [
    {
      id: 'python',
      label: 'Python',
      about: 'Services, tools and data work in Python',
      short: 'Python',
      console: 'pyproject',
      project: 'pyproject',
      file: 'python',
      main: '__main__.py',
      named: word => word.toLowerCase().replace(/ /g, '_') + '.py',
      at: 2,
    },
  ],
} satisfies WizardPart;
