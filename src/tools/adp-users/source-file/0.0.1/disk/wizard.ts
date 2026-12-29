/* What the plain source file brings to the New Project wizard: the languages that have no tool of their own, how
   their projects and files are named, and which kinds they are of. */
import { nth } from '../../../../../core/platform/present';
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const pascal = (words: string): string =>
  words
    .split(' ')
    .map(word => nth(word, 0).toUpperCase() + word.slice(1))
    .join('');
const snake = (words: string): string => words.toLowerCase().replace(/ /g, '_');
/* neither has a project tool of its own */
const PROJECT = { '': 'application-project' } as const;
const plain = { console: 'application-project', project: 'application-project', file: 'source-file' } as const;

/* what Maven leaves behind; Go leaves nothing in the project */
const BUILT = ['target/'];

export const wizard = {
  otherFile: 'source-file',
  languages: [
    {
      id: 'java',
      label: 'Java or Kotlin',
      about: 'Services on the JVM',
      short: 'Java',
      ...plain,
      main: 'Main.java',
      named: word => pascal(word) + '.java',
      port: 5084,
      texts,
      templates: {
        console: {
          from: 'java/console',
          name: 'Java task tool',
          folder: 'task-tool-java',
          ignores: BUILT,
          kinds: PROJECT,
        },
        service: {
          from: 'java/service',
          name: 'Tasks',
          folder: 'tasks-java',
          ignores: BUILT,
          kinds: PROJECT,
        },
        worker: {
          from: 'java/worker',
          name: 'Reminders',
          folder: 'reminders-java',
          ignores: BUILT,
          kinds: PROJECT,
        },
      },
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
      port: 5085,
      texts,
      templates: {
        console: {
          from: 'go/console',
          name: 'Go task tool',
          folder: 'task-tool-go',
          kinds: PROJECT,
        },
        service: {
          from: 'go/service',
          name: 'Tasks',
          folder: 'tasks-go',
          kinds: PROJECT,
        },
        worker: {
          from: 'go/worker',
          name: 'Reminders',
          folder: 'reminders-go',
          kinds: PROJECT,
        },
      },
      at: 4,
    },
  ],
} satisfies WizardPart;
