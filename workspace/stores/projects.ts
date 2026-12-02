/* Projects, as the program answers it: each account's own list of the folders it opened as projects, kept in the data
   folder of the system and in no repository (FR-042 to FR-044). A project of the list is a folder in a clone: its
   repository, the branch or tag that is checked out there, and its root folder in it. */
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import { readSettings } from '../../src/storage/disk/settings';
import { Projects, ProjectsSnapshotSchema } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { shortGuidOf } from '../../src/storage/ids';
import { SETTINGS_FILE } from '../../src/storage/rules';
import { BADGE_COLOURS, initialsOf } from '../../src/storage/text';
import type { Account } from '../accounts';
import { refOf, repositoryOf, SOLUTION } from '../project';
import { readKept, writeKept } from '../system';
import { accountOf, type Listed, type Workspace } from './shared';

interface Kept {
  projects: Listed[];
  lastOpenedId: string;
}
const text = async (file: string): Promise<string | null> => {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
};
const isFolder = async (path: string): Promise<boolean> => (await stat(path).catch(() => null))?.isDirectory() ?? false;

export function serveProjects(workspace: Workspace): void {
  const { server } = workspace;
  let revision = 0;
  const file = (account: Account): string => join(workspace.folders.data, 'accounts', account.id, 'projects.yaml');
  /* the lists as they were last read or written, so that a call on a project does not read a file for it */
  const lists = new Map<string, Kept>();
  const listOf = async (account: Account): Promise<Kept> => {
    let list = lists.get(account.id);
    if (!list) {
      const kept = await readKept(file(account));
      const read = (kept ? parse(kept) : null) as Partial<Kept> | null;
      lists.set(account.id, (list = { projects: read?.projects ?? [], lastOpenedId: read?.lastOpenedId ?? '' }));
    }
    return list;
  };
  const keep = async (account: Account, kept: Kept): Promise<void> => {
    lists.set(account.id, kept);
    await writeKept(file(account), stringify(kept));
  };
  workspace.listed = async (account, projectId) =>
    (await listOf(account)).projects.find(project => project.id === projectId);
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
    await keep(account, kept);
    await tell(account, call);
    return { project: await projectOf(listed) };
  });
  server.on(Projects.method.forget, async (request, call) => {
    const account = accountOf(workspace, call);
    const kept = await listOf(account);
    kept.projects = kept.projects.filter(project => project.id !== request.projectId);
    if (kept.lastOpenedId === request.projectId) kept.lastOpenedId = kept.projects[0]?.id ?? '';
    await keep(account, kept);
    await tell(account, call);
    return snapshot(account);
  });
  /* Opens a project of the account's list: its root folder is read, and from then on what changes in it is told. A
     folder that holds no project any more is refused in words, and stays in the list. */
  server.on(Projects.method.open, async (request, call) => {
    const account = accountOf(workspace, call);
    const kept = await listOf(account);
    const listed = kept.projects.find(project => project.id === request.projectId);
    if (!listed) throw new Refused('unknown', 'That project is not in your list.');
    const opened = await workspace.opened.of(call, listed.id);
    if (kept.lastOpenedId !== listed.id) {
      kept.lastOpenedId = listed.id;
      await keep(account, kept);
    }
    /* the errors that are known when it opens: all of them, unless the project is large */
    await opened.disk.ready();
    return { project: { ...(await projectOf(listed)), errors: opened.disk.errors().length } };
  });
  /* a project is made by the step that writes files */
  server.on(Projects.method.create, () => {
    throw new Refused('not-yet', 'This version of the program opens the projects that are there and makes none yet.');
  });
}
