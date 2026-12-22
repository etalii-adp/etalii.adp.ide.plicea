/* What Rust brings to the New Project wizard: the language, how its projects and files are named, and which kinds they
   are of. */
import type { WizardPart } from '../../../../../core/platform/kind';

export const wizard = {
  languages: [
    {
      id: 'rust',
      label: 'Rust',
      about: 'Services and tools where speed counts',
      short: 'Rust',
      console: 'srcproject',
      project: 'srcproject',
      file: 'srcfile',
      main: 'main.rs',
      named: word => word.toLowerCase().replace(/ /g, '_') + '.rs',
      at: 5,
    },
  ],
} satisfies WizardPart;
