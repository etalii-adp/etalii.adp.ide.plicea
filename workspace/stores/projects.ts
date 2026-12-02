/* Projects, as the program answers it: each account's own list of the folders it opened as projects, kept in the data
   folder of the system and in no repository (FR-042 to FR-044). A project of the list is a folder in a clone: its
   repository, the branch or tag that is checked out there, and its root folder in it. */
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import { readSettings } from '../../src/storage/disk/settings';
import { Projects, ProjectsSnapshotSchema } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { shortGuidOf } from '../../src/storage/ids';
import { SETTINGS_FILE } from '../../src/storage/rules';
import { BADGE_COLOURS, initialsOf } from '../../src/storage/text';
import type { Account } from '../accounts';
import { readKept, writeKept } from '../system';
import { accountOf, type Workspace } from './shared';

/* a project as an account's list keeps it */
interface Listed {
  id: string;
  name: string;
  colour: string;
  /* the folder of the clone, and the project's root folder in it, with / between its folders */
  repository: string;
  root: string;
}
interface Kept {
  projects: Listed[];
  lastOpenedId: string;
}
/* the kind the .adp of a project's root folder says, before its version */
const SOLUTION = 'adp/structure-solution';

const text = async (file: string): Promise<string | null> => {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
};
const isFolder = async (path: string): Promise<boolean> => (await stat(path).catch(() => null))?.isDirectory() ?? false;

/* the folder of the clone a folder is in: the nearest folder above it, or itself, that holds git's own */
async function repositoryOf(folder: string): Promise<string | null> {
  for (let at = folder; ; at = dirname(at)) {
    if (await stat(join(at, '.git')).catch(() => null)) return at;
    if (dirname(at) === at) return null;
  }
}
/* The branch that is checked out in a clone, or the first seven digits of the commit where none is, read from what git
   keeps of it; git itself is not run to list a project. */
export async function refOf(repository: string): Promise<string> {
  let git = join(repository, '.git');
  /* a worktree has a file that says where its own is */
  const pointer = (await stat(git).catch(() => null))?.isFile() ? await text(git) : null;
  const elsewhere = pointer?.match(/^gitdir: (.+)$/m)?.[1].trim();
  if (elsewhere) git = resolve(repository, elsewhere);
  const head = (await text(join(git, 'HEAD')))?.trim() ?? '';
  return head.startsWith('ref: ') ? head.slice(5).replace(/^refs\/heads\//, '') : head.slice(0, 7);
}

export function serveProjects(workspace: Workspace): void {
  const { server } = workspace;
  let revision = 0;
  const file = (account: Account): string => join(workspace.folders.data, 'accounts', account.id, 'projects.yaml');
  const listOf = async (account: Account): Promise<Kept> => {
    const kept = await readKept(file(account));
    const read = (kept ? parse(kept) : null) as Partial<Kept> | null;
    return { projects: read?.projects ?? [], lastOpenedId: read?.lastOpenedId ?? '' };
  };
  const projectOf = async (listed: Listed) => ({
    id: listed.id,
    name: listed.name,
    initials: initialsOf(listed.name),
    colour: listed.colour,
    path: listed.root ? join(listed.repository, ...listed.root.split('/')) : listed.repository,
    branch: await refOf(listed.repository),
    repository: listed.repository,
    ref: await refOf(listed.repository),
    root: listed.root,
  });
  const snapshot = async (account: Account) => {
    const kept = await listOf(account);
    return {
      revision,
      projects: await Promise.all(kept.projects.map(projectOf)),
      lastOpenedId: kept.lastOpenedId,
      folders: true,
    };
  };
  /* tells every window of an account its list; no other account hears of it */
  const tell = async (account: Account, call: Call): Promise<void> => {
    revision++;
    const told = await snapshot(account);
    server.emit('Projects', '', revision, call, ProjectsSnapshotSchema, connection =>
      connection.account === account.id ? told : null,
    );
  };

  server.on(Projects.method.read, (_request, call) => snapshot(accountOf(workspace, call)));
  server.on(Projects.method.add, async (request, call) => {
    const account = accountOf(workspace, call);
    const named = request.folder.trim();
    if (!named) throw new Refused('incomplete', 'Enter the folder of the project.');
    if (!isAbsolute(named))
      throw new Refused('not-a-folder', `${named} is not a whole path. Enter the folder as your computer names it.`);
    if (!(await isFolder(named))) throw new Refused('not-a-folder', `${named} is not a folder on this computer.`);
    const folder = await realpath(named);
    const repository = (await repositoryOf(folder)) ?? folder;
    /* the root folder: the one that was named, from the root of the repository, or the one that is asked for below it */
    const asked = request.root
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '');
    if (asked.split('/').includes('..') || isAbsolute(asked))
      throw new Refused('outside', `${request.root} is not a folder in ${folder}.`);
    const dir = asked ? join(folder, ...asked.split('/')) : folder;
    const root = relative(repository, dir).split(sep).join('/');
    const settings = await text(join(dir, SETTINGS_FILE));
    const read = settings === null ? null : readSettings(settings);
    if (!read || 'error' in read || read.settings.kind.split('@')[0] !== SOLUTION)
      throw new Refused(
        'no-project',
        `${dir} holds no project: ${settings === null ? `it has no ${SETTINGS_FILE} file` : `its ${SETTINGS_FILE} file is not that of a solution`}.`,
      );
    const kept = await listOf(account);
    const id = shortGuidOf(repository + '\n' + root);
    const listed: Listed = kept.projects.find(project => project.id === id) ?? {
      id,
      name: read.settings.name,
      colour: BADGE_COLOURS[kept.projects.length % BADGE_COLOURS.length],
      repository,
      root,
    };
    listed.name = read.settings.name;
    /* the project that was opened last is the first of the list */
    kept.projects = [listed, ...kept.projects.filter(project => project.id !== id)];
    kept.lastOpenedId = id;
    await writeKept(file(account), stringify(kept));
    await tell(account, call);
    return { project: await projectOf(listed) };
  });
  server.on(Projects.method.forget, async (request, call) => {
    const account = accountOf(workspace, call);
    const kept = await listOf(account);
    kept.projects = kept.projects.filter(project => project.id !== request.projectId);
    if (kept.lastOpenedId === request.projectId) kept.lastOpenedId = kept.projects[0]?.id ?? '';
    await writeKept(file(account), stringify(kept));
    await tell(account, call);
    return snapshot(account);
  });
  /* what is in a project is read by the step that follows this one */
  const notYet = (): never => {
    throw new Refused('not-yet', 'This version of the program lists your projects and does not open them yet.');
  };
  server.on(Projects.method.open, notYet);
  server.on(Projects.method.create, notYet);
}
