/* What C# brings to the New Project wizard: the language, how its projects and files are named, and which kinds they
   are of. */
import { nth } from '../../../../../core/platform/present';
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const pascal = (words: string): string =>
  words
    .split(' ')
    .map(word => nth(word, 0).toUpperCase() + word.slice(1))
    .join('');

/* what its builds leave behind */
const BUILT = ['bin/', 'obj/', '.vs/', '*.user'];

export const wizard = {
  languages: [
    {
      id: 'csharp',
      label: 'C# on .NET',
      about: 'Applications and services on .NET',
      short: 'C#',
      console: 'code-dotnet-project',
      project: 'application-project',
      file: 'source-csharp',
      main: 'Program.cs',
      named: word => pascal(word) + '.cs',
      port: 5081,
      texts,
      templates: {
        console: {
          from: 'console',
          name: 'C# task tool',
          folder: 'TaskTool',
          ignores: BUILT,
          tools: { 'TaskTool.Tests': ['adp/code-dotnet-tests-xunit'] },
        },
        service: {
          from: 'service',
          name: 'Tasks',
          folder: 'Tasks',
          ignores: BUILT,
          tools: { 'Tasks.Tests': ['adp/code-dotnet-tests-xunit'] },
        },
        worker: {
          from: 'worker',
          name: 'Reminders',
          folder: 'Reminders',
          ignores: BUILT,
          tools: { 'Reminders.Tests': ['adp/code-dotnet-tests-xunit'] },
        },
      },
      at: 0,
    },
  ],
} satisfies WizardPart;
