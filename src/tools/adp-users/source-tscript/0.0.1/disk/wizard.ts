/* What TypeScript brings to the New Project wizard: the language, how its projects and files are named, and which
   kinds they are of. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  languages: [
    {
      id: 'typescript',
      label: 'TypeScript on Node.js',
      about: 'Services and tools in TypeScript',
      short: 'TypeScript',
      console: 'srcproject',
      project: 'srcproject',
      file: 'srcfile',
      main: 'main.ts',
      named: word => word.toLowerCase().replace(/ /g, '-') + '.ts',
      at: 1,
    },
  ],
} satisfies WizardPart;
