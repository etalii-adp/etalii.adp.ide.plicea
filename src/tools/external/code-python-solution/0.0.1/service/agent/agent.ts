/* What a Python solution offers the agent a person set (src/core/platform/service/agent.ts): the solution in words (its
   members, its dependencies, and what is wrong), and the functions that change it as the designer's pages do: a member
   added or taken away, and, through library-python, the packages of its groups. Every parameter is of its own type, and
   each change answers what it did and what is wrong afterwards. Nothing here reads a disk; installing, compiling, testing,
   running and debugging are calls of the service that the agent is offered beside these. */
import type { AgentForm, AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addMember,
  changed,
  dependencyFunctions,
  problemsSaid,
  projectPathOf,
  projectSaid,
  readPyproject,
  removeMember,
  workspaceSaid,
} from '../../../../../libraries/library-python/0.0.1/public';
import { meta } from './meta';

type Doc = string;

const FOLDER: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 400,
  description:
    "The folder of a project, by its path from the folder of the solution's pyproject.toml, as packages/atlas-readings, or packages/* for every folder in packages.",
};

/** The solution in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const read = readPyproject(doc);
  if (!read.read) {
    return `The file cannot be read as a pyproject.toml: ${read.findings[0]?.message ?? ''} Change it as text first.`;
  }
  return ['A Python solution.', ...workspaceSaid(read), ...projectSaid(read), ...problemsSaid(read)].join('\n');
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_member',
    'Adds a folder to the members of the workspace, so that the project in it is installed with the others.',
    { folder: FOLDER },
    ['folder'],
    (doc, args) => {
      const folder = projectPathOf(textArg(args, 'folder'));
      return changed('Add member', addMember(doc, folder), `The workspace holds ${folder}.`);
    },
  ),
  fn(
    'remove_member',
    'Takes a folder out of the members of the workspace; its files stay.',
    { folder: FOLDER },
    ['folder'],
    (doc, args) => {
      const folder = projectPathOf(textArg(args, 'folder'));
      return changed('Remove member', removeMember(doc, folder), `The workspace no longer holds ${folder}.`);
    },
  ),
  ...dependencyFunctions(),
];

export const agent: AgentForm<Doc> = {
  name: 'python_solution',
  about:
    'A Python solution is a pyproject.toml with a uv workspace: the folders of its projects (its members) and the packages whoever works on it has (its groups, as group:dev). Read it first; change it with add_member, remove_member, set_dependency, move_dependency and remove_dependency. A project of it is changed by the functions of the Python project. The file stays as it is written but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { read, findings } = readPyproject(doc);
    return read ? undefined : findings[0]?.message;
  },
  describe,
  functions: withMeta(functions, meta),
};
