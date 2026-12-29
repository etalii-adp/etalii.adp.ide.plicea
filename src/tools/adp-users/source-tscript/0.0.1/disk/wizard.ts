/* What TypeScript brings to the New Project wizard: the language, how its projects and files are named, and which
   kinds they are of. */
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

/* the packages of a workspace are its projects, and its own package.json is its solution, beside them */
const WORKSPACE = { '': 'structure-group', 'package.json': 'code-nodejs-solution' } as const;
const TESTS = ['adp/code-nodejs-tests'];

/* what its builds leave behind */
const BUILT = ['node_modules/', 'dist/'];

export const wizard = {
  languages: [
    {
      id: 'typescript',
      label: 'TypeScript on Node.js',
      about: 'Services and tools in TypeScript',
      short: 'TypeScript',
      console: 'application-project',
      project: 'application-project',
      file: 'source-file',
      main: 'main.ts',
      named: word => word.toLowerCase().replace(/ /g, '-') + '.ts',
      port: 5082,
      texts,
      templates: {
        console: {
          from: 'console',
          name: 'TypeScript task tool',
          folder: 'task-tool-node',
          ignores: BUILT,
          kinds: WORKSPACE,
          tools: { 'packages/cli': TESTS, 'packages/core': TESTS },
        },
        service: {
          from: 'service',
          name: 'Tasks',
          folder: 'tasks-node',
          ignores: BUILT,
          kinds: WORKSPACE,
          tools: { 'packages/domain': TESTS, 'packages/service': TESTS },
        },
        worker: { from: 'worker', name: 'Reminders', folder: 'reminders-node', ignores: BUILT, tools: { '': TESTS } },
      },
      at: 1,
    },
  ],
} satisfies WizardPart;
