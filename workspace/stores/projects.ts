/* Projects, as the program answers it: each account's own list of the folders it opened as projects, kept in the data
   folder of the system and in no repository (FR-042 to FR-044). A project of the list is a folder in a clone: its
   repository, the branch or tag that is checked out there, and its root folder in it. */
import { execFile } from 'node:child_process';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import { projectWizard } from '../../src/storage/backends/common/catalogue';
import type { Call } from '../../src/storage/backends/common/server/core';
import { projectName } from '../../src/storage/backends/common/server/wizard-plan';
import { readSettings } from '../../src/storage/disk/settings';
import { Catalogue } from '../../src/storage/gen/adp/storage/v1/catalogue_pb';
import { Projects, ProjectsSnapshotSchema } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { shortGuidOf } from '../../src/storage/ids';
import { SETTINGS_FILE, slug } from '../../src/storage/rules';
import { BADGE_COLOURS, initialsOf } from '../../src/storage/text';
import type { Account } from '../accounts';
import { newProject } from '../create';
import { refOf, repositoryOf, SOLUTION } from '../project';
import { readKept, writeKept } from '../system';
import { writeNew } from '../write';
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
/* Runs git for a new project: done, refused by git, or missing where git cannot be started. Nothing a person typed is
   read by a shell. */
const git = (args: string[], cwd?: string): Promise<'done' | 'refused' | 'missing'> =>
  new Promise(done =>
    execFile('git', args, { cwd, windowsHide: true }, error =>
      done(!error ? 'done' : typeof error.code === 'number' ? 'refused' : 'missing'),
    ),
  );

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
  /* enters a folder that holds a project in an account's list, as the first of it, and tells its windows */
  const enter = async (account: Account, given: string, givenRoot: string, call: Call) => {
    const named = given.trim();
    if (!named) throw new Refused('incomplete', 'Enter the folder of the project.');
    if (!isAbsolute(named))
      throw new Refused('not-a-folder', `${named} is not a whole path. Enter the folder as your computer names it.`);
    if (!(await isFolder(named))) throw new Refused('not-a-folder', `${named} is not a folder on this computer.`);
    const folder = await realpath(named);
    const repository = (await repositoryOf(folder)) ?? folder;
    /* the root folder: the one that was named, from the root of the repository, or the one that is asked for below it */
    const asked = givenRoot
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '');
    if (asked.split('/').includes('..') || isAbsolute(asked))
      throw new Refused('outside', `${givenRoot} is not a folder in ${folder}.`);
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
  };
  server.on(Projects.method.add, (request, call) =>
    enter(accountOf(workspace, call), request.folder, request.root, call),
  );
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

  /* ---- the New Project wizard: what it asks is the product's, and what it makes is written as files ---- */
  const wizard = projectWizard();
  server.on(Catalogue.method.readProjectWizard, () => wizard);
  /* The folder a new project is made in: the one that was named, with ~ for the person's own folder, or one made of
     the project's name where none was, as the wizard shows it. It is empty or not there; what git keeps of a clone
     that holds nothing yet does not count. */
  const folderFor = async (given: string, name: string): Promise<string> => {
    const asked = given.trim();
    const path = !asked
      ? join(homedir(), 'git', slug(name))
      : asked === '~'
        ? homedir()
        : /^~[\\/]/.test(asked)
          ? join(homedir(), asked.slice(2))
          : asked;
    if (!isAbsolute(path))
      throw new Refused('not-a-folder', `${asked} is not a whole path. Enter the folder as your computer names it.`);
    const entry = await stat(path).catch(() => null);
    if (entry && !entry.isDirectory())
      throw new Refused('not-a-folder', `${path} is a file. A project is made in a folder.`);
    if (entry && (await readdir(path)).some(held => held !== '.git'))
      throw new Refused('not-empty', `${path} is not empty. A new project is made in an empty folder.`);
    return path;
  };
  /* Makes a project of what the wizard was told (FR-017, FR-023): its hierarchy as folders and files in an empty
     folder, with the .gitignore and .gitattributes of its root, and a repository of its own where the folder is in
     none. Nothing is committed: the files are the person's first change, as in a JetBrains IDE. */
  server.on(Projects.method.create, async (request, call) => {
    const account = accountOf(workspace, call);
    const name = projectName(request.name);
    if ((await listOf(account)).projects.some(project => project.name.toLowerCase() === name.toLowerCase()))
      throw new Refused('taken', `There is already a project called "${name}".`);
    /* a copy of an example is of the storage in the page, which has the examples */
    if (request.exampleId) throw new Refused('invalid', 'That example is not here.');
    const { files } = newProject(wizard, workspace.catalogue, name, request);
    const folder = await folderFor(request.path, name);
    /* a folder in a repository is of that repository, on the branch that is checked out there */
    const inRepository = !!(await repositoryOf(folder));
    const branch = request.branch.trim() || 'main';
    if (!inRepository && (await git(['check-ref-format', '--branch', branch])) === 'refused')
      throw new Refused('invalid', `"${branch}" is not a name a branch can have.`);
    await writeNew(folder, files);
    if (!inRepository && (await git(['init', '--quiet', `--initial-branch=${branch}`], folder)) !== 'done')
      workspace.says(`git made no repository in ${folder}: the new project is in none.`);
    return enter(account, folder, '', call);
  });
}
