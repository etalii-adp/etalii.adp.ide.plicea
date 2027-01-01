/* What a Rust solution offers the agent a person set (src/core/platform/service/agent.ts): the solution in words (its
   members, what its crates share, its dependencies, and what is wrong), and the functions that change it as the
   designer's pages do: a member added or taken away, the resolver set, and, through library-rust, the fields and the
   dependencies its crates share. Every parameter is of its own type, and each change answers what it did and what is
   wrong afterwards. Nothing here reads a disk; building, testing and running are a person's, from the title bar and the
   designer. */
import type { AgentForm, AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addMember,
  changed,
  crateSaid,
  cratePathOf,
  dependencyFunctions,
  fieldFunction,
  problemsSaid,
  readCargoToml,
  removeMember,
  RESOLVERS,
  setResolver,
  workspaceSaid,
} from '../../../../../libraries/library-rust/0.0.1/public';
import { meta } from './meta';

type Doc = string;

const FOLDER: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 400,
  description:
    "The folder of a crate, by its path from the folder of the solution's Cargo.toml, as crates/meter-readings, or crates/* for every folder in crates.",
};

/** The solution in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const read = readCargoToml(doc);
  if (!read.read) {
    return `The file cannot be read as a Cargo.toml: ${read.findings[0]?.message ?? ''} Change it as text first.`;
  }
  return ['A Rust solution.', ...workspaceSaid(read), ...crateSaid(read), ...problemsSaid(read)].join('\n');
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_member',
    'Adds a folder to the members of the workspace, so that cargo builds the crate in it with the others.',
    { folder: FOLDER },
    ['folder'],
    (doc, args) => {
      const folder = cratePathOf(textArg(args, 'folder'));
      return changed('Add member', addMember(doc, folder), `The workspace holds ${folder}.`);
    },
  ),
  fn(
    'remove_member',
    'Takes a folder out of the members of the workspace; its files stay.',
    { folder: FOLDER },
    ['folder'],
    (doc, args) => {
      const folder = cratePathOf(textArg(args, 'folder'));
      return changed('Remove member', removeMember(doc, folder), `The workspace no longer holds ${folder}.`);
    },
  ),
  fn(
    'set_resolver',
    'Sets which resolver chooses the versions of the dependencies.',
    {
      resolver: {
        type: 'string',
        enum: [...RESOLVERS],
        description: 'The resolver: 3 for the edition 2024, 2 for 2021, 1 for older ones.',
      },
    },
    ['resolver'],
    (doc, args) => {
      const resolver = textArg(args, 'resolver');
      return changed('Set resolver', setResolver(doc, resolver), `Its resolver is ${resolver}.`);
    },
  ),
  fieldFunction('workspace'),
  ...dependencyFunctions('workspace'),
];

export const agent: AgentForm<Doc> = {
  name: 'rust_solution',
  about:
    'A Rust solution is a Cargo.toml with a workspace: the folders of its crates (its members), the fields its crates share (version, edition), and the dependencies they take from it. Read it first; change it with add_member, remove_member, set_resolver, set_shared_field, set_shared_dependency and remove_shared_dependency. A crate of it is changed by the functions of the Rust project. The file stays as it is written but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { read, findings } = readCargoToml(doc);
    return read ? undefined : findings[0]?.message;
  },
  describe,
  functions: withMeta(functions, meta),
};
