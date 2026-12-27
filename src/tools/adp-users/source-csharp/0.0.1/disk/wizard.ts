/* What C# brings to the New Project wizard: the language, how its projects and files are named, and which kinds they
   are of. */
import type { WizardPart } from '../../../../../core/platform/kind';
import { nth } from '../../../../../core/platform/present';

const pascal = (words: string): string =>
  words
    .split(' ')
    .map(word => nth(word, 0).toUpperCase() + word.slice(1))
    .join('');

export const wizard = {
  languages: [
    {
      id: 'csharp',
      label: 'C# on .NET',
      about: 'Applications and services on .NET',
      short: 'C#',
      console: 'netproj',
      project: 'srcproject',
      file: 'csharp',
      main: 'Program.cs',
      named: word => pascal(word) + '.cs',
      at: 0,
    },
  ],
} satisfies WizardPart;
