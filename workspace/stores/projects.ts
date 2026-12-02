/* Projects, as the program answers it: each account's own list of the folders it opened as projects, kept in the data
   folder of the system and in no repository (FR-042 to FR-044). A project of the list is a folder in a clone: its
   repository, the branch or tag that is checked out there, and its root folder in it. */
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
import { cloneFolderName, SETTINGS_FILE, slug } from '../../src/storage/rules';
import { BADGE_COLOURS, initialsOf } from '../../src/storage/text';
import type { Account } from '../accounts';
import { newProject } from '../create';
import { GitRefused, runGit } from '../git/run';
import { refOf, repositoryOf, SOLUTION } from '../project';
import { readKept, writeKept } from '../system';
import { writeNew } from '../write';
import { accountOf, type Listed, type Placed, type Workspace } from './shared';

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
/* a path as the person typed it, with ~ for their own folder */
const fromHome = (asked: string): string =>
  asked === '~' ? homedir() : /^~[\\/]/.test(asked) ? join(homedir(), asked.slice(2)) : asked;
/* The root folder that is asked for below a folder, with / between its folders and nothing where it is the folder
   itself. It is refused where it would be outside. */
function rootAsked(given: string, within: string): string {
  const asked = given
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  if (asked.split('/').includes('..') || isAbsolute(asked))
    throw new Refused('outside', `${given} is not a folder in ${within}.`);
  return asked;
}
/* Where the project of a folder is: the folder as the computer names it, and its root folder below it where that is
   not the folder itself. Refused in words where it is no folder, or holds no project. */
async function placed(given: string, givenRoot: string): Promise<Placed> {
  const named = given.trim();
  if (!named) throw new Refused('incomplete', 'Enter the folder of the project.');
  if (!isAbsolute(named))
    throw new Refused('not-a-folder', `${named} is not a whole path. Enter the folder as your computer names it.`);
  if (!(await isFolder(named))) throw new Refused('not-a-folder', `${named} is not a folder on this computer.`);
  const folder = await realpath(named);
  const repository = (await repositoryOf(folder)) ?? folder;
  /* the root folder: the one that was named, from the root of the repository, or the one that is asked for below it */
  const asked = rootAsked(givenRoot, folder);
  const dir = asked ? join(folder, ...asked.split('/')) : folder;
  const root = relative(repository, dir).split(sep).join('/');
  const settings = await text(join(dir, SETTINGS_FILE));
  const read = settings === null ? null : readSettings(settings);
  if (!read || 'error' in read || read.settings.kind.split('@')[0] !== SOLUTION)
    throw new Refused(
      'no-project',
      `${dir} holds no project: ${settings === null ? `it has no ${SETTINGS_FILE} file` : `its ${SETTINGS_FILE} file is not that of a solution`}.`,
    );
  return { id: shortGuidOf(repository + '\n' + root), name: read.settings.name, repository, root };
}
/* The project the program is started on (contracts/workspace-service.md, "Starting it"): the root folder that was
   named, from the root of the repository the folder is in, and what is said where that holds no project; else the
   folder itself where it holds the .adp of a solution; else the one folder below it that does. Nothing where there is
   none, or more than one: the program lists the projects then. */
export async function startedOn(folder: string, root: string): Promise<Placed | { said: string } | undefined> {
  const at = (dir: string, below: string): Promise<Placed | { said: string }> =>
    placed(dir, below).catch((error: unknown) => {
      if (error instanceof Refused) return { said: error.message };
      throw error;
    });
  const itself = await at(root ? ((await repositoryOf(folder)) ?? folder) : folder, root);
  if (root || !('said' in itself)) return itself;
  const below: Placed[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const found = await at(join(folder, entry.name), '');
    if (!('said' in found)) below.push(found);
  }
  return below.length === 1 ? below[0] : undefined;
}
/* what a folder is for that something is made in: how that is said, and whether what git keeps of a repository that
   holds nothing yet counts as something in it */
interface MadeIn {
  into: string;
  empty: string;
  gitCounts: boolean;
}
const NEW_PROJECT: MadeIn = {
  into: 'A project is made in a folder.',
  empty: 'A new project is made in an empty folder.',
  gitCounts: false,
};
/* git clones into no folder that holds anything, a repository of its own included */
const CLONE: MadeIn = {
  into: 'A repository is cloned into a folder.',
  empty: 'A repository is cloned into an empty folder.',
  gitCounts: true,
};
/* Whether a branch can have a name, as git says; where there is no git to ask, the name is taken, and the project is
   made in no repository. */
const branchNamed = (name: string): Promise<boolean> =>
  runGit(homedir(), 'checkName', name).then(
    ran => ran.code === 0,
    error => error instanceof GitRefused && error.missing,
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
  /* enters a project in an account's list, as the first of it and the one that was opened last */
  const list = async (account: Account, at: Placed): Promise<Listed> => {
    const kept = await listOf(account);
    const listed: Listed = kept.projects.find(project => project.id === at.id) ?? {
      id: at.id,
      name: at.name,
      colour: BADGE_COLOURS[kept.projects.length % BADGE_COLOURS.length],
      repository: at.repository,
      root: at.root,
    };
    listed.name = at.name;
    kept.projects = [listed, ...kept.projects.filter(project => project.id !== at.id)];
    kept.lastOpenedId = at.id;
    await keep(account, kept);
    return listed;
  };
  /* The project the program was started on is in the list of whoever signs in, first: entered once for an account in
     a run of the program, so that a list somebody arranged since, or took the project off, stays as it is. */
  const entered = new Map<string, Promise<unknown>>();
  const withStarted = (account: Account): Promise<unknown> => {
    const { started } = workspace;
    if (!started) return Promise.resolve();
    let once = entered.get(account.id);
    if (!once) entered.set(account.id, (once = list(account, started)));
    return once;
  };
  const snapshot = async (account: Account) => {
    await withStarted(account);
    const kept = await listOf(account);
    const started = workspace.started?.id ?? '';
    return {
      revision,
      projects: await Promise.all(kept.projects.map(projectOf)),
      lastOpenedId: kept.lastOpenedId,
      folders: true,
      startedId: kept.projects.some(project => project.id === started) ? started : '',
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
    const at = await placed(given, givenRoot);
    /* the project the program was started on is in the list before anything else is entered before it */
    await withStarted(account);
    /* the project that was opened last is the first of the list */
    const listed = await list(account, at);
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
  /* The folder a new project is made in, or a repository is cloned into: the one that was named, with ~ for the
     person's own folder, or one of the name that is given where none was, as the page shows it. It is empty or not
     there; for a new project what git keeps of a clone that holds nothing yet does not count. */
  const folderFor = async (given: string, name: string, made: MadeIn): Promise<string> => {
    const asked = given.trim();
    const path = asked ? fromHome(asked) : join(homedir(), 'git', name);
    if (!isAbsolute(path))
      throw new Refused('not-a-folder', `${asked} is not a whole path. Enter the folder as your computer names it.`);
    const entry = await stat(path).catch(() => null);
    if (entry && !entry.isDirectory()) throw new Refused('not-a-folder', `${path} is a file. ${made.into}`);
    if (entry && (await readdir(path)).some(held => made.gitCounts || held !== '.git'))
      throw new Refused('not-empty', `${path} is not empty. ${made.empty}`);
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
    const folder = await folderFor(request.path, slug(name), NEW_PROJECT);
    /* a folder in a repository is of that repository, on the branch that is checked out there */
    const inRepository = !!(await repositoryOf(folder));
    const branch = request.branch.trim() || 'main';
    if (!inRepository && !(await branchNamed(branch)))
      throw new Refused('invalid', `"${branch}" is not a name a branch can have.`);
    await writeNew(folder, files);
    if (!inRepository && !(await runGit(folder, 'init', branch).then(Boolean, () => false)))
      workspace.says(`git made no repository in ${folder}: the new project is in none.`);
    return enter(account, folder, '', call);
  });

  /* A project from an address (FR-006): the repository is cloned into the folder the person names, or one of the
     repository's name, with the branch or the tag that was asked checked out, and the project in its root folder is
     entered. What is the person's own is with git's credential helper and the SSH agent, as in a terminal (FR-037).
     The root folder is checked before anything is cloned, the address and the name of the branch or the tag by the
     table before git is started, and where git refuses it leaves no folder itself.
     A clone whose root folder holds no project stays where it is, which is said: "Open" enters a project of it. */
  server.on(Projects.method.clone, async (request, call) => {
    const account = accountOf(workspace, call);
    const from = fromHome(request.address.trim());
    if (!from) throw new Refused('incomplete', 'Enter the address of the repository.');
    const at = request.ref.trim();
    rootAsked(request.root, 'the repository');
    const folder = await folderFor(request.folder, cloneFolderName(from), CLONE);
    try {
      await runGit(homedir(), 'clone', from, folder, at);
    } catch (error) {
      if (error instanceof GitRefused) throw new Refused(error.missing ? 'unavailable' : 'git', error.words);
      throw error;
    }
    try {
      return await enter(account, folder, request.root, call);
    } catch (error) {
      if (error instanceof Refused && error.code === 'no-project')
        throw new Refused(
          'no-project',
          `The repository is cloned into ${folder}, and ${error.message} "Open" enters a project of that folder by its root folder.`,
        );
      throw error;
    }
  });
}
