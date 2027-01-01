/* What a Rust project offers the agent a person set (src/core/platform/service/agent.ts): the crate in words (its name,
   version and edition, its dependencies and features, and what is wrong), and the functions that change it as the
   designer's pages do: through library-rust its fields and its dependencies, and here a field taken from the workspace
   and its features. Every parameter is of its own type, and each change answers what it did and what is wrong
   afterwards. Nothing here reads a disk; building, testing and running are a person's, from the title bar and the
   designer. */
import type { AgentForm, AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, textsArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  changed,
  crateSaid,
  dependencyFunctions,
  fieldFunction,
  inheritField,
  problemsSaid,
  readCargoToml,
  removeFeature,
  setFeature,
  SHARED_FIELDS,
} from '../../../../../libraries/library-rust/0.0.1/public';
import { meta } from './meta';

type Doc = string;

const FEATURE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 64,
  description: 'A feature by its name, as default or serde.',
};

/** The crate in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const read = readCargoToml(doc);
  if (!read.read) {
    return `The file cannot be read as a Cargo.toml: ${read.findings[0]?.message ?? ''} Change it as text first.`;
  }
  return ['A Rust project.', ...crateSaid(read), ...problemsSaid(read)].join('\n');
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fieldFunction('package'),
  fn(
    'take_from_workspace',
    'Takes a field of the package from its workspace, in place of a value of its own; set_package_field gives it one again.',
    {
      field: {
        type: 'string',
        enum: [...SHARED_FIELDS],
        description: `What is taken from the workspace: ${SHARED_FIELDS.join(', ')}.`,
      },
    },
    ['field'],
    (doc, args) => {
      const asked = textArg(args, 'field');
      const field = SHARED_FIELDS.find(one => one === asked);
      if (!field) {
        throw new Error(`field is one of ${SHARED_FIELDS.join(', ')}.`);
      }
      return changed(`Take ${field} from the workspace`, inheritField(doc, field), `Its ${field} is the workspace's.`);
    },
  ),
  ...dependencyFunctions('package'),
  fn(
    'set_feature',
    'Adds a feature of the package, or sets what one turns on.',
    {
      feature: FEATURE,
      enables: {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: 100 },
        maxItems: 100,
        description:
          'What it turns on: other features by their names, an optional dependency as dep:serde, a feature of a dependency as serde/derive; none where the list is empty.',
      },
    },
    ['feature', 'enables'],
    (doc, args) => {
      const feature = textArg(args, 'feature');
      const enables = textsArg(args, 'enables');
      return changed(
        'Set feature',
        setFeature(doc, feature, enables),
        `The feature ${feature} turns on ${enables.join(', ') || 'nothing more'}.`,
      );
    },
  ),
  fn('remove_feature', 'Takes a feature of the package away.', { feature: FEATURE }, ['feature'], (doc, args) => {
    const feature = textArg(args, 'feature');
    return changed('Remove feature', removeFeature(doc, feature), `The feature ${feature} is gone.`);
  }),
];

export const agent: AgentForm<Doc> = {
  name: 'rust_project',
  about:
    'A Rust project is the Cargo.toml of a crate: its name, version and edition, its dependencies (to run, to test, to build) and its features. Read it first; change it with set_package_field, take_from_workspace, set_dependency, remove_dependency, set_feature and remove_feature. The solution whose members hold it is changed by the functions of the Rust solution. The file stays as it is written but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { read, findings } = readCargoToml(doc);
    return read ? undefined : findings[0]?.message;
  },
  describe,
  functions: withMeta(functions, meta),
};
