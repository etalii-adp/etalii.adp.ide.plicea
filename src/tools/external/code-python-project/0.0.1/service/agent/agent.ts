/* What a Python project offers the agent a person set (src/core/platform/service/agent.ts): the project in words (its
   fields, its dependencies and programs, and what is wrong), and the functions that change it as the designer's pages do,
   all of them library-python's. Every parameter is of its own type, and each change answers what it did and what is wrong
   afterwards. Nothing here reads a disk; installing, compiling, testing, running and debugging are calls of the service
   that the agent is offered beside these. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  dependencyFunctions,
  fieldFunction,
  problemsSaid,
  projectSaid,
  readPyproject,
  scriptFunctions,
} from '../../../../../libraries/library-python/0.0.1/public';
import { meta } from './meta';

type Doc = string;

/** The project in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const read = readPyproject(doc);
  if (!read.read) {
    return `The file cannot be read as a pyproject.toml: ${read.findings[0]?.message ?? ''} Change it as text first.`;
  }
  return ['A Python project.', ...projectSaid(read), ...problemsSaid(read)].join('\n');
}

const functions: ReadonlyArray<AgentFunction<Doc>> = [fieldFunction(), ...dependencyFunctions(), ...scriptFunctions()];

export const agent: AgentForm<Doc> = {
  name: 'python_project',
  about:
    'A Python project is a pyproject.toml and the folder it is in: its name, version and the versions of Python it runs on, the packages it depends on (to run, by an extra, or by a group as group:dev), and the programs it installs. Read it first; change it with set_project_field, set_dependency, move_dependency, remove_dependency, set_program and remove_program. The solution whose members hold it is changed by the functions of the Python solution. The file stays as it is written but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { read, findings } = readPyproject(doc);
    return read ? undefined : findings[0]?.message;
  },
  describe,
  functions: withMeta(functions, meta),
};
