/* What Python brings to the New Project wizard: the language, how its projects and files are named, and which kinds
   they are of. */
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';
import type { WizardTemplate } from '../../../../../core/platform/kind';

/* a pyproject.toml is kept by a solution and by a project alike, so a template says which each folder is */
const workspaceOf = (...packages: string[]): NonNullable<WizardTemplate['kinds']> => ({
  '': 'code-python-solution',
  ...Object.fromEntries(packages.map(name => [`packages/${name}`, 'code-python-project' as const])),
});
const PROJECT = { '': 'code-python-project' } as const;
const TESTS = ['adp/code-python-tests'];

/* what its builds leave behind */
const BUILT = ['.venv/', '__pycache__/', '.pytest_cache/'];

export const wizard = {
  languages: [
    {
      id: 'python',
      label: 'Python',
      about: 'Services, tools and data work in Python',
      short: 'Python',
      console: 'code-python-project',
      project: 'code-python-project',
      file: 'source-python',
      main: '__main__.py',
      named: word => word.toLowerCase().replace(/ /g, '_') + '.py',
      port: 5083,
      texts,
      templates: {
        console: {
          from: 'console',
          name: 'Python task tool',
          folder: 'task-tool-python',
          ignores: BUILT,
          kinds: workspaceOf('task-tool-core', 'task-tool'),
          tools: { 'packages/task-tool-core': TESTS, 'packages/task-tool': TESTS },
        },
        service: {
          from: 'service',
          name: 'Tasks',
          folder: 'tasks-python',
          ignores: BUILT,
          kinds: workspaceOf('tasks-domain', 'tasks-service'),
          tools: { 'packages/tasks-domain': TESTS, 'packages/tasks-service': TESTS },
        },
        worker: {
          from: 'worker',
          name: 'Reminders',
          folder: 'reminders-python',
          ignores: BUILT,
          kinds: PROJECT,
          tools: { '': TESTS },
        },
      },
      at: 2,
    },
  ],
} satisfies WizardPart;
