/* What Rust brings to the New Project wizard: the language, how its projects and files are named, and which kinds they
   are of. */
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

/* the crates of a workspace are its projects, and its own Cargo.toml is its solution, beside them */
const WORKSPACE = { '': 'structure-group', 'Cargo.toml': 'code-rust-solution' } as const;
const TESTS = ['adp/code-rust-tests'];

/* what its builds leave behind */
const BUILT = ['target/'];

export const wizard = {
  languages: [
    {
      id: 'rust',
      label: 'Rust',
      about: 'Services and tools where speed counts',
      short: 'Rust',
      console: 'application-project',
      project: 'application-project',
      file: 'source-file',
      main: 'main.rs',
      named: word => word.toLowerCase().replace(/ /g, '_') + '.rs',
      port: 5086,
      texts,
      templates: {
        console: {
          from: 'console',
          name: 'Rust task tool',
          folder: 'task-tool-rust',
          ignores: BUILT,
          kinds: WORKSPACE,
          tools: { 'crates/task-tool-core': TESTS, 'crates/task-tool': TESTS },
        },
        service: {
          from: 'service',
          name: 'Tasks',
          folder: 'tasks-rust',
          ignores: BUILT,
          kinds: WORKSPACE,
          tools: { 'crates/tasks-domain': TESTS, 'crates/tasks-service': TESTS },
        },
        worker: { from: 'worker', name: 'Reminders', folder: 'reminders-rust', ignores: BUILT, tools: { '': TESTS } },
      },
      at: 5,
    },
  ],
} satisfies WizardPart;
