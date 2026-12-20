/* What the plain source file brings to the New Project wizard: the languages that have no tool of their own, how
   their projects and files are named, and which kinds they are of. */
import type { WizardPart } from '../../../../../core/platform/kind';

const pascal = (words: string): string =>
  words
    .split(' ')
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join('');
const snake = (words: string): string => words.toLowerCase().replace(/ /g, '_');
const plain = { console: 'srcproject', project: 'srcproject', file: 'srcfile' };

export const wizard = {
  languages: [
    {
      id: 'java',
      label: 'Java or Kotlin',
      about: 'Services on the JVM',
      short: 'Java',
      ...plain,
      main: 'Main.java',
      named: word => pascal(word) + '.java',
      at: 3,
    },
    {
      id: 'go',
      label: 'Go',
      about: 'Small services and tools',
      short: 'Go',
      ...plain,
      main: 'main.go',
      named: word => snake(word) + '.go',
      at: 4,
    },
    {
      id: 'rust',
      label: 'Rust',
      about: 'Services and tools where speed counts',
      short: 'Rust',
      ...plain,
      main: 'main.rs',
      named: word => snake(word) + '.rs',
      at: 5,
    },
  ],
} satisfies WizardPart;
