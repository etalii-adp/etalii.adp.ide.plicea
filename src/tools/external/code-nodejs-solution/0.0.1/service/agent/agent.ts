/* What a Node.js solution offers the agent a person set (src/core/platform/service/agent.ts): the solution in words (its
   workspaces, its package, its scripts and dependencies, and what is wrong), and the functions that change it as the
   designer's pages do: a workspace added or taken away, and, through library-nodejs, its name, version and description,
   its scripts and its dependencies set. Every parameter is of its own type, and each change answers what it did and what
   is wrong afterwards. Nothing here reads a disk; installing, building, testing and running are a person's, from the
   title bar and the designer. */
import type { AgentForm, AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addWorkspace,
  readPackageJson,
  removeWorkspace,
  workspacePathOf,
} from '../../../../../libraries/library-nodejs/0.0.1/public';
import { changed, packageFunctions, packageSaid } from '../../../../../libraries/library-nodejs/0.0.1/public';
import { meta } from './meta';

type Doc = string;

const WORKSPACE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 400,
  description:
    "A folder of the solution's packages, by its path from the folder of the package.json, as packages/outage-library, or packages/* for every folder in packages.",
};

/** The solution in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const read = readPackageJson(doc);
  if (!read.read) {
    return `The file cannot be read as a package.json: ${read.findings[0]?.message ?? ''} Change it as text first.`;
  }
  return [
    `A Node.js solution of ${read.workspaces.length} workspace${read.workspaces.length === 1 ? '' : 's'}: ${read.workspaces.map(one => one.path).join(', ') || 'none'}.`,
    ...packageSaid(read),
  ].join('\n');
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_workspace',
    'Adds a folder to the workspaces of the solution, so that npm installs and links the package in it.',
    { workspace: WORKSPACE },
    ['workspace'],
    (doc, args) => {
      const path = workspacePathOf(textArg(args, 'workspace'));
      return changed('Add workspace', addWorkspace(doc, path), `The solution holds the workspace ${path}.`);
    },
  ),
  fn(
    'remove_workspace',
    'Takes a folder out of the workspaces of the solution; its files stay.',
    { workspace: WORKSPACE },
    ['workspace'],
    (doc, args) => {
      const path = workspacePathOf(textArg(args, 'workspace'));
      return changed('Remove workspace', removeWorkspace(doc, path), `The solution no longer holds ${path}.`);
    },
  ),
  ...packageFunctions,
];

export const agent: AgentForm<Doc> = {
  name: 'nodejs_solution',
  about:
    'A Node.js solution is a package.json with workspaces: the folders of its packages (packages/*), its own name, version and description, its scripts (build, test, start) and its dependencies. Read it first; change it with add_workspace, remove_workspace, set_package_field, set_script, remove_script, set_dependency and remove_dependency. A package of it is changed by the functions of the Node.js project. The file stays as npm writes it but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { read, findings } = readPackageJson(doc);
    return read ? undefined : findings[0]?.message;
  },
  describe,
  functions: withMeta(functions, meta),
};
