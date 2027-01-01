/* What a Node.js project offers the agent a person set (src/core/platform/service/agent.ts): the package in words (its
   name, version and type, its scripts and dependencies, and what is wrong), and the functions of library-nodejs that
   change it as the designer's pages do: its name, version and description, its scripts and its dependencies. Every
   parameter is of its own type, and each change answers what it did and what is wrong afterwards. Nothing here reads a
   disk; installing, building, testing and running are a person's, from the title bar and the designer. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { packageFunctions, packageSaid, readPackageJson } from '../../../../../libraries/library-nodejs/0.0.1/public';
import { meta } from './meta';

type Doc = string;

/** The package in words, as the agent reads it. */
export function describe(doc: Doc): string {
  const read = readPackageJson(doc);
  if (!read.read) {
    return `The file cannot be read as a package.json: ${read.findings[0]?.message ?? ''} Change it as text first.`;
  }
  return ['A Node.js project.', ...packageSaid(read)].join('\n');
}

export const agent: AgentForm<Doc> = {
  name: 'nodejs_project',
  about:
    'A Node.js project is the package.json of a package: its name, version and description, its scripts (build, test, start) and its dependencies. Read it first; change it with set_package_field, set_script, remove_script, set_dependency and remove_dependency. The solution whose workspaces hold it is changed by the functions of the Node.js solution. The file stays as npm writes it but for what is changed.',
  read: source => source,
  write: doc => doc,
  unread: doc => {
    const { read, findings } = readPackageJson(doc);
    return read ? undefined : findings[0]?.message;
  },
  describe,
  functions: withMeta(packageFunctions, meta),
};
