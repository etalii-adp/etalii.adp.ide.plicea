/* Projects, as the program answers it: each account's own list of the folders it opened as projects, kept in the data
   folder of the system and in no repository (FR-042 to FR-044). A project of the list is a folder in a clone: its
   repository, the branch or tag that is checked out there, and its root folder in it. */
import { readdir, realpath, rm, stat } from 'node:fs/promises';
import { ignored } from '../../../log';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { readText } from '../../../files';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import { addressRefusal } from '../../../storage/remotes';
import { projectWizard } from '../../common/catalogue';
import type { Call } from '../../common/core';
import { projectName } from '../../common/wizard-plan';
import { readSettings } from '../../../disk/settings';
import { Catalogue, type ProjectWizard } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import {
  Projects,
  ProjectsSnapshotSchema,
  type ProjectSchema,
  type WorkspaceSchema,
} from '../../../storage/gen/adp/storage/v1/projects_pb';
import { shortGuidOf } from '../../../storage/ids';
import { cloneFolderName, projectNameRefusal, SETTINGS_FILE, slug } from '../../../storage/rules';
import { BADGE_COLOURS, initialsOf } from '../../../storage/text';
import type { Account } from '../accounts';
import { DEFAULT_WORKSPACE, type DataFolder, type DataUser, type DataWorkspace } from '../admin/data-folder';
import { newProject } from '../create';
import { exampleCopy, exampleOffers } from '../examples';
import {
  addRemoteTo,
  branchNameTaken,
  clone,
  init,
  remoteAddresses,
  remoteNames,
} from '../../../git/program/repository';
import { commit } from '../../../git/program/commit';
import { GitRefused } from '../../../git/program/run';
import { ChangeState } from '../../../storage/gen/adp/storage/v1/git_pb';
import { readRoot, type RootRead } from '../../../git/program/status';
import { isWithin, localPathOf, refOf, repositoryOf } from '../where';
import { SOLUTION } from '../nodes';
import { readKept, writeKept } from '../system';
import { writeNew } from '../write';
import { trustKept } from '../trust';
import { accountOf, type Listed, type Placed, type Workspace } from './shared';
import { present } from '../../../platform/present';

interface Kept {
  projects: Listed[];
  lastOpenedId: string;
}
const text = async (file: string): Promise<string | null> => {
  try {
    return await readText(file);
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
    .replace(/^\/+|(?<!\/)\/+$/g, '');
  if (asked.split('/').includes('..') || isAbsolute(asked)) {
    throw new Refused('outside', `${given} is not a folder in ${within}.`);
  }
  return asked;
}
/* Where the project of a folder is: the folder as the computer names it, and its root folder below it where that is
   not the folder itself. Refused in words where it is no folder, or holds no project. */
async function placed(given: string, givenRoot: string): Promise<Placed> {
  const named = given.trim();
  if (!named) {
    throw new Refused('incomplete', 'Enter the folder of the project.');
  }
  if (!isAbsolute(named)) {
    throw new Refused('not-a-folder', `${named} is not a whole path. Enter the folder as your computer names it.`);
  }
  if (!(await isFolder(named))) {
    throw new Refused('not-a-folder', `${named} is not a folder on this computer.`);
  }
  const folder = await realpath(named);
  const repository = (await repositoryOf(folder)) ?? folder;
  /* the root folder: the one that was named, from the root of the repository, or the one that is asked for below it */
  const asked = rootAsked(givenRoot, folder);
  const dir = asked ? join(folder, ...asked.split('/')) : folder;
  const root = relative(repository, dir).split(sep).join('/');
  const settings = await text(join(dir, SETTINGS_FILE));
  const read = settings === null ? null : readSettings(settings);
  if (!read || 'error' in read || read.settings.kind.split('@')[0] !== SOLUTION) {
    throw new Refused(
      'no-project',
      `${dir} holds no project: ${settings === null ? `it has no ${SETTINGS_FILE} file` : `its ${SETTINGS_FILE} file is not that of a solution`}.`,
    );
  }
  return { id: shortGuidOf(repository + '\n' + root), name: read.settings.name, repository, root };
}
/* The project the program is started on (contracts/workspace-service.md, "Starting it"): the root folder that was
   named, from the root of the repository the folder is in, and what is said where that holds no project; else the
   folder itself where it holds the .adp of a solution; else the one folder below it that does. Nothing where there is
   none, or more than one: the program lists the projects then. */
export async function startedOn(folder: string, root: string): Promise<Placed | { said: string } | undefined> {
  const at = (dir: string, below: string): Promise<Placed | { said: string }> =>
    placed(dir, below).catch((error: unknown) => {
      if (error instanceof Refused) {
        return { said: error.message };
      }
      throw error;
    });
  const itself = await at(root ? ((await repositoryOf(folder)) ?? folder) : folder, root);
  if (root || !('said' in itself)) {
    return itself;
  }
  const below: Placed[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue;
    }
    const found = await at(join(folder, entry.name), '');
    if (!('said' in found)) {
      below.push(found);
    }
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
  branchNameTaken(homedir(), name).catch((error: unknown) => error instanceof GitRefused && error.missing);

/* Has the workspace's server answer the calls of Projects: the projects of each account, made, cloned, renamed and
   removed. */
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
  /* the project the program was started on is in the list as soon as anything asks for one of it */
  workspace.listed = async (account, projectId) => {
    if (projectId === workspace.started?.id) {
      await withStarted(account);
    }
    return (await listOf(account)).projects.find(project => project.id === projectId);
  };
  /* ---- the workspaces of who is signed in (spec 101, user story 3): folders of that person's own in the data
     folder. A program without a data folder has none ---- */
  type Held = DataWorkspace & { path: string };
  interface Place {
    data: DataFolder;
    user: DataUser;
    workspaces: Held[];
  }
  const placeOf = async (account: Account): Promise<Place | undefined> => {
    const place = await workspace.users?.placeOf(account);
    if (!place) {
      return undefined;
    }
    const workspaces = (await place.data.workspaces(place.user)).map(one => ({
      ...one,
      path: place.data.folderOf(place.user, one),
    }));
    return { ...place, workspaces };
  };
  /* the workspace a folder is in, where it is in one of them */
  const holding = (place: Place | undefined, path: string): Held | undefined =>
    place?.workspaces.find(one => isWithin(one.path, path));
  /* A path as the computer really names it, where links are followed: of the nearest folder of it that is there, for a
     folder that is still to be made. */
  const realOf = async (path: string): Promise<string> => {
    const real = await realpath(path).catch(() => null);
    if (real) {
      return real;
    }
    const parent = dirname(path);
    return parent === path ? path : join(await realOf(parent), basename(path));
  };
  /* With a data folder, what somebody enters, makes, clones into or clones from in the data folder is in one of their
     own workspaces, so that nobody reaches the repositories of another account by their folder (spec 101, FR-018). A
     folder outside the data folder is taken as before (spec 101, "Open" of any folder of the computer), and so is the
     project the program was started on, which is in everybody's list. */
  const confined = async (account: Account, path: string, what: string): Promise<void> => {
    const place = await placeOf(account);
    if (!place) {
      return;
    }
    const real = await realOf(path);
    if (!isWithin(await realOf(place.data.root), real)) {
      return;
    }
    const started = workspace.started?.repository;
    if (started && isWithin(await realOf(started), real)) {
      return;
    }
    for (const one of place.workspaces) {
      if (isWithin(await realOf(one.path), real)) {
        return;
      }
    }
    throw new Refused('outside', `${path} is in the data folder, and not in one of your workspaces. ${what}`.trim());
  };
  const NO_WORKSPACES = (): Refused =>
    new Refused('not-here', 'This program has no data folder, and so no workspaces.');
  /* the workspace a call names, of the person's own alone; the first where it names none */
  const chosen = (place: Place, id: string): Held => {
    if (id === EXAMPLES) {
      throw new Refused(
        'examples',
        `${EXAMPLES_NAME} holds the examples of the published version: it is not renamed or deleted, and nothing new is made in it. Start Over takes the examples afresh.`,
      );
    }
    const found = id ? place.workspaces.find(one => one.id === id) : place.workspaces[0];
    if (!found) {
      throw new Refused('unknown', 'That workspace is not one of yours.');
    }
    return found;
  };
  const workspaceName = (place: Place, given: string, but?: Held): string => {
    const name = given.trim().replace(/\s+/g, ' ');
    if (!name) {
      throw new Refused('incomplete', 'Enter a name for the workspace.');
    }
    if (place.workspaces.some(one => one !== but && one.name.toLowerCase() === name.toLowerCase())) {
      throw new Refused('taken', `You have a workspace called "${name}" already.`);
    }
    return name;
  };
  /* a clone or a new project whose folder is right in a workspace gets its repository file there, once */
  const entered = async (account: Account, folder: string): Promise<void> => {
    const place = await placeOf(account);
    const held = place?.workspaces.find(one => one.path === dirname(folder));
    if (!place || !held) {
      return;
    }
    const named = await place.data.repositories(place.user, held);
    if (!named.some(one => one.repository.folder === basename(folder))) {
      await place.data.addRepository(place.user, held, basename(folder), { folder: basename(folder) });
    }
  };
  /* The workspace a listed project is shown in: the one of the data folder that holds its repository; in the
     online version, Examples for the clone's, and the person's Default for one outside the data folder, as the projects
     made before workspaces were (etalii.adp spec 105, amendment 2, research R16) */
  const workspaceIdOf = (listed: Pick<Listed, 'repository'>, place?: Place): string => {
    const { examples } = workspace;
    if (examples && isWithin(examples.folder, listed.repository)) {
      return EXAMPLES;
    }
    const held = holding(place, listed.repository)?.id;
    if (held || !examples) {
      return held ?? '';
    }
    return (place?.workspaces.find(one => one.name === DEFAULT_WORKSPACE) ?? place?.workspaces[0])?.id ?? '';
  };
  const projectOf = async (listed: Listed, place?: Place) => ({
    workspaceId: workspaceIdOf(listed, place),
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
  const list = async (account: Account, at: Placed, opens = true): Promise<Listed> => {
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
    if (opens || !kept.projects.some(project => project.id === kept.lastOpenedId)) {
      kept.lastOpenedId = at.id;
    }
    await keep(account, kept);
    return listed;
  };
  /* The other projects of the online version's Examples are in every account's list too, once, after the ones there,
     without becoming the one that was opened last (spec 105, FR-041) */
  const examplesFor = new Map<string, Promise<unknown>>();
  const withExamples = (account: Account): Promise<unknown> => {
    const also = workspace.examples?.also ?? [];
    if (!also.length) {
      return Promise.resolve();
    }
    let once = examplesFor.get(account.id);
    if (!once) {
      examplesFor.set(
        account.id,
        (once = (async () => {
          const kept = await listOf(account);
          let added = false;
          for (const at of also) {
            if (!kept.projects.some(project => project.id === at.id)) {
              kept.projects.push({
                id: at.id,
                name: at.name,
                colour: BADGE_COLOURS[kept.projects.length % BADGE_COLOURS.length],
                repository: at.repository,
                root: at.root,
              });
              added = true;
            }
          }
          if (added) {
            await keep(account, kept);
          }
        })()),
      );
    }
    return once;
  };
  /* The project the program was started on is in the list of whoever signs in, first: entered once for an account in
     a run of the program, so that a list somebody arranged since, or took the project off, stays as it is. It is the
     project opened last only for an account that has none yet: the online version of Plicea starts a worker on Atlas
     at every visit, and a person signing in again finds the project they had open last. */
  const startedFor = new Map<string, Promise<unknown>>();
  const withStarted = (account: Account): Promise<unknown> => {
    const { started } = workspace;
    if (!started) {
      return Promise.resolve();
    }
    let once = startedFor.get(account.id);
    if (!once) {
      startedFor.set(account.id, (once = list(account, started, false)));
    }
    return once;
  };
  const snapshot = async (account: Account) => {
    await withStarted(account);
    await withExamples(account);
    const kept = await listOf(account);
    const started = workspace.started?.id ?? '';
    const place = await placeOf(account);
    const workspaces: Array<MessageInitShape<typeof WorkspaceSchema>> = [];
    if (workspace.examples) {
      workspaces.push({
        id: EXAMPLES,
        name: EXAMPLES_NAME,
        folder: workspace.examples.folder,
        repositories: 1,
      });
    }
    for (const one of place?.workspaces ?? []) {
      workspaces.push({
        id: one.id,
        name: one.name,
        folder: one.path,
        repositories: await present(place, 'place').data.repositoryCount(present(place, 'place').user, one),
      });
    }
    const projects: Array<MessageInitShape<typeof ProjectSchema>> = await Promise.all(
      kept.projects.map(listed => projectOf(listed, place)),
    );
    /* the projects that are listed and do not open, right after the one they are listed after (shared.ts) */
    const others = workspace.parts?.others;
    if (others) {
      const named = new Set(projects.map(project => project.name));
      const after = projects.findIndex(project => project.name === others.after) + 1;
      projects.splice(
        after,
        0,
        ...others.projects.filter(other => !named.has(other.name)).map(other => ({ ...other })),
      );
    }
    return {
      revision,
      workspaces,
      projects,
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
    /* a folder of another person's is answered nothing of, not even whether it holds a project */
    if (isAbsolute(given.trim())) {
      await confined(account, given.trim(), 'A project is opened from one of them.');
    }
    const at = await placed(given, givenRoot);
    if (at.id !== workspace.started?.id) {
      for (const folder of [at.repository, join(at.repository, ...at.root.split('/').filter(Boolean))]) {
        await confined(account, folder, 'A project is opened from one of them.');
      }
    }
    /* the project the program was started on is in the list before anything else is entered before it */
    await withStarted(account);
    /* the project that was opened last is the first of the list */
    const listed = await list(account, at);
    await entered(account, at.repository);
    await tell(account, call);
    return { project: await projectOf(listed, await placeOf(account)) };
  };
  server.on(Projects.method.add, (request, call) =>
    enter(accountOf(workspace, call), request.folder, request.root, call),
  );
  server.on(Projects.method.forget, async (request, call) => {
    const account = accountOf(workspace, call);
    const kept = await listOf(account);
    kept.projects = kept.projects.filter(project => project.id !== request.projectId);
    if (kept.lastOpenedId === request.projectId) {
      kept.lastOpenedId = kept.projects[0]?.id ?? '';
    }
    await keep(account, kept);
    await tell(account, call);
    return snapshot(account);
  });
  /* Opens a project of the account's list: its root folder is read, and from then on what changes in it is told. A
     folder that holds no project any more is refused in words, and stays in the list. */
  server.on(Projects.method.open, async (request, call) => {
    const others = workspace.parts?.others;
    if (others?.projects.some(other => other.id === request.projectId)) {
      throw new Refused('unavailable', others.closed.replace('{{name}}', others.after));
    }
    const account = accountOf(workspace, call);
    const kept = await listOf(account);
    const listed = kept.projects.find(project => project.id === request.projectId);
    if (!listed) {
      throw new Refused('unknown', 'That project is not in your list.');
    }
    const opened = await workspace.opened.of(call, listed.id);
    if (kept.lastOpenedId !== listed.id) {
      kept.lastOpenedId = listed.id;
      await keep(account, kept);
    }
    /* the errors that are known when it opens: all of them, unless the project is large */
    await opened.disk.ready();
    return {
      project: { ...(await projectOf(listed, await placeOf(account))), errors: opened.disk.errors().length },
    };
  });

  /* ---- the New Project wizard: what it asks is the product's, and what it makes is written as files ---- */
  const wizard = projectWizard();
  /* with the examples, which are loaded the first time the wizard is opened */
  let offered: Promise<ProjectWizard> | undefined;
  server.on(
    Catalogue.method.readProjectWizard,
    () =>
      (offered ??= exampleOffers().then(examples => {
        wizard.examples.push(...examples);
        return wizard;
      })),
  );
  /* The folder a new project is made in, or a repository is cloned into: the one that was named, with ~ for the
     person's own folder, or one of the name that is given where none was, as the page shows it. It is empty or not
     there; for a new project what git keeps of a clone that holds nothing yet does not count. */
  const folderFor = async (
    given: string,
    name: string,
    made: MadeIn,
    base = join(homedir(), 'git'),
  ): Promise<string> => {
    const asked = given.trim();
    const path = asked ? fromHome(asked) : join(base, name);
    if (!isAbsolute(path)) {
      throw new Refused('not-a-folder', `${asked} is not a whole path. Enter the folder as your computer names it.`);
    }
    const entry = await stat(path).catch(() => null);
    if (entry && !entry.isDirectory()) {
      throw new Refused('not-a-folder', `${path} is a file. ${made.into}`);
    }
    if (entry && (await readdir(path)).some(held => made.gitCounts || held !== '.git')) {
      throw new Refused('not-empty', `${path} is not empty. ${made.empty}`);
    }
    return path;
  };
  /* A folder beside another that is not there yet, of a name or of that name with a number after it. */
  const freeBeside = async (folder: string, name: string, taken: Set<string>): Promise<string> => {
    for (let count = 1; ; count++) {
      const free = count === 1 ? name : `${name}-${count}`;
      const at = join(dirname(folder), free);
      if (!taken.has(at) && !(await stat(at).catch(() => null))) {
        taken.add(at);
        return free;
      }
    }
  };
  /* Makes a repository of a folder an example brought beside a project, with everything in it as its first commit. It
     has no remote. The commit is by who git says the person is, and by the name of their account where git knows no
     one. What git does not do is said, and the files stay. */
  const committedOnce = async (
    account: Account,
    folder: string,
    branch: string,
    files: readonly string[],
  ): Promise<void> => {
    const every = files.map(path => ({ path, state: ChangeState.UNVERSIONED }));
    const scratch = join(workspace.folders.data, 'scratch');
    const by = await workspace.commitsAs?.(account);
    try {
      await init(folder, branch);
      try {
        await commit(folder, '', every, 'First commit', false, scratch, by);
      } catch (error) {
        if (by || !account.name || !account.email) {
          throw error;
        }
        await commit(folder, '', every, 'First commit', false, scratch, { name: account.name, email: account.email });
      }
    } catch (error) {
      if (!(error instanceof GitRefused)) {
        throw error;
      }
      workspace.says(`git made no first commit in ${folder}: ${error.words}`);
    }
  };
  /* Makes a project of what the wizard was told (FR-017, FR-023): its hierarchy as folders and files in an empty
     folder, with the .gitignore and .gitattributes of its root, and a repository of its own where the folder is in
     none. Nothing is committed: the files are the person's first change, as in a JetBrains IDE. */
  server.on(Projects.method.create, async (request, call) => {
    const account = accountOf(workspace, call);
    const name = projectName(request.name);
    const had = projectNameRefusal(
      name,
      (await listOf(account)).projects.map(project => project.name),
    );
    if (had) {
      throw new Refused('taken', had);
    }
    /* where no folder is named it is one in the workspace that was chosen, or the person's first */
    const place = await placeOf(account);
    const into = place ? chosen(place, request.workspaceId) : undefined;
    const folder = await folderFor(request.path, slug(name), NEW_PROJECT, into?.path);
    await confined(account, folder, 'A project is made in one of them.');
    /* a folder in a repository is of that repository, on the branch that is checked out there; one in a workspace is
       a repository of its own, although the data folder around it is one too */
    const repository = holding(place, folder) ? null : await repositoryOf(folder);
    /* a copy of an example is the example's files, and what its links lead to beside it (examples.ts) */
    const taken = new Set([folder]);
    /* a project with nothing in it is no copy: said before anything is copied (planOf says the rest) */
    if (request.empty && request.exampleId) {
      throw new Refused('invalid', 'An empty project is of no kind, and has no choices, recipes or example.');
    }
    const copy = request.exampleId
      ? await exampleCopy(
          request.exampleId,
          name,
          repository ? relative(repository, folder).split(sep).join('/') : '',
          repository ? undefined : one => freeBeside(folder, one, taken),
        )
      : null;
    const files = copy?.files ?? newProject(wizard, workspace.catalogue, name, request).files;
    const branch = request.branch.trim() || copy?.branch || 'main';
    if (!repository && !(await branchNamed(branch))) {
      throw new Refused('invalid', `"${branch}" is not a name a branch can have.`);
    }
    /* where its repository goes, checked before anything is written (spec 106, FR-006) */
    const remote = request.remote.trim();
    const refusal = remote ? addressRefusal(remote) : '';
    if (refusal) {
      throw new Refused('invalid', refusal);
    }
    /* the repositories an example links to are made first, beside the project: what is written of them is taken away
       again where the project cannot be */
    for (const one of copy?.beside ?? []) {
      await confined(account, join(dirname(folder), one.folder), 'A project is made in one of them.');
    }
    const beside: string[] = [];
    try {
      for (const one of copy?.beside ?? []) {
        const at = join(dirname(folder), one.folder);
        await writeNew(at, one.files);
        beside.push(at);
      }
      await writeNew(folder, files);
      /* a project the wizard made here holds nothing but what this person chose, so they trust it to run its code
         (etalii.adp spec 126, FR-030); a copy of an example is asked about as any project that came from elsewhere */
      if (!copy) {
        await trustKept(workspace.folders.data, account.id, folder, true);
      }
    } catch (error) {
      for (const at of beside) {
        await rm(at, { recursive: true, force: true }).catch(ignored('workspace/stores/projects'));
      }
      throw error;
    }
    for (const one of copy?.beside ?? []) {
      const at = join(dirname(folder), one.folder);
      await committedOnce(account, at, branch, [...one.files.keys()]);
      await entered(account, at);
    }
    const made =
      !repository &&
      (await init(folder, branch).then(
        () => true,
        () => false,
      ));
    if (!repository && !made) {
      workspace.says(`git made no repository in ${folder}: the new project is in none.`);
    }
    /* the repository it was made in goes to origin; one that was there keeps the remotes it has (FR-007) */
    if (remote && (made || (repository && !(await remoteNames(repository)).length))) {
      await addRemoteTo(repository ?? folder, 'origin', remote);
    }
    return enter(account, folder, copy?.root ?? '', call);
  });

  /* The repository a new project would be made in, and where that goes (spec 106, FR-003): the wizard says so in its
     step "Repository" and asks nothing where it has a remote. A folder that would be a repository of its own, or that
     the person may not make a project in, is none: the create says why. */
  server.on(Projects.method.readRepositoryAt, async (request, call) => {
    const account = accountOf(workspace, call);
    const asked = request.path.trim();
    const place = await placeOf(account);
    const into = place ? chosen(place, request.workspaceId) : undefined;
    const name = request.name.trim();
    if (!asked && !name) {
      return {};
    }
    const folder = asked ? fromHome(asked) : join(into?.path ?? join(homedir(), 'git'), slug(name));
    if (!isAbsolute(folder)) {
      return {};
    }
    if (
      await confined(account, folder, '').then(
        () => false,
        () => true,
      )
    ) {
      return {};
    }
    const repository = holding(place, folder) ? null : await repositoryOf(folder);
    if (!repository) {
      return {};
    }
    const remotes = await remoteAddresses(repository).catch(() => []);
    return { folder: repository, remotes };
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
    if (!from) {
      throw new Refused('incomplete', 'Enter the address of the repository.');
    }
    const at = request.ref.trim();
    rootAsked(request.root, 'the repository');
    const place = await placeOf(account);
    const into = place ? chosen(place, request.workspaceId) : undefined;
    const folder = await folderFor(request.folder, cloneFolderName(from), CLONE, into?.path);
    await confined(account, folder, 'A repository is cloned into one of them.');
    /* a repository of this computer is cloned from one of the person's own workspaces alone */
    const local = await localPathOf(from, homedir());
    if (local) {
      await confined(account, local, 'A repository on this computer is cloned from one of them.');
    }
    try {
      await clone(homedir(), from, folder, at);
    } catch (error) {
      if (error instanceof GitRefused) {
        throw new Refused(error.missing ? 'unavailable' : 'git', error.words);
      }
      throw error;
    }
    try {
      return await enter(account, folder, request.root, call);
    } catch (error) {
      if (error instanceof Refused && error.code === 'no-project') {
        throw new Refused(
          'no-project',
          `The repository is cloned into ${folder}, and ${error.message} "Open" enters a project of that folder by its root folder.`,
        );
      }
      throw error;
    }
  });

  /* what deleting a workspace loses for good, per project of it (spec 105, FR-044, research R17) */
  server.on(Projects.method.readWorkspaceLoss, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    const held = chosen(place, request.workspaceId || '-');
    const kept = await listOf(account);
    const projects = [];
    for (const project of kept.projects.filter(one => workspaceIdOf(one, place) === held.id)) {
      projects.push({ name: project.name, lost: lossOf(await readRoot(project.repository, project.root)) });
    }
    return { projects };
  });

  /* ---- making, renaming and deleting a workspace ---- */
  server.on(Projects.method.createWorkspace, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    await place.data.addWorkspace(place.user, workspaceName(place, request.name));
    await tell(account, call);
    return snapshot(account);
  });
  server.on(Projects.method.renameWorkspace, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    const held = chosen(place, request.workspaceId || '-');
    await place.data.renameWorkspace(place.user, held, workspaceName(place, request.name, held));
    await tell(account, call);
    return snapshot(account);
  });
  server.on(Projects.method.deleteWorkspace, async (request, call) => {
    const account = accountOf(workspace, call);
    const place = await placeOf(account);
    if (!place) {
      throw NO_WORKSPACES();
    }
    const held = chosen(place, request.workspaceId || '-');
    /* in the online version a delete is lost for good: the name is typed to confirm it, and checked here (FR-044) */
    if (workspace.inBrowser && request.confirmName !== held.name) {
      throw new Refused('confirm', `Type ${held.name} to delete it.`);
    }
    if (place.workspaces.length === 1) {
      throw new Refused('last', `${held.name} is your only workspace, and stays.`);
    }
    const holds = await place.data.repositoryCount(place.user, held);
    if (holds && !request.withRepositories) {
      throw new Refused(
        'not-empty',
        `${held.name} holds ${holds} ${holds === 1 ? 'repository. It is' : 'repositories. They are'} deleted with it.`,
      );
    }
    /* its projects leave the list before their folders go */
    const kept = await listOf(account);
    const gone = kept.projects.filter(project => workspaceIdOf(project, place) === held.id);
    if (gone.length) {
      kept.projects = kept.projects.filter(project => !gone.includes(project));
      if (gone.some(project => project.id === kept.lastOpenedId)) {
        kept.lastOpenedId = kept.projects[0]?.id ?? '';
      }
      await keep(account, kept);
    }
    await place.data.deleteWorkspace(place.user, held);
    await tell(account, call);
    return snapshot(account);
  });
}

/* the workspace "Examples" of the online version, by its id and its name (spec 105, amendment 2) */
export const EXAMPLES = 'examples';
export const EXAMPLES_NAME = 'Examples';

/* Why the work of a repository is lost for good where its folder goes, in words; empty where all of it is on a remote
   (spec 105, FR-044). */
export function lossOf(read: RootRead): string {
  if (read.unavailable) {
    return 'It is no repository git can read: everything in it is lost.';
  }
  const lost: string[] = [];
  if (!read.remotes.length) {
    lost.push('it has no remote, so all of its work is lost');
  } else if (read.head && !read.upstream) {
    lost.push(`its branch ${read.branch || read.detached} was never pushed`);
  } else if (read.ahead) {
    lost.push(`${read.ahead} ${read.ahead === 1 ? 'commit is' : 'commits are'} not pushed`);
  }
  if (read.changed.length) {
    lost.push(`${read.changed.length} ${read.changed.length === 1 ? 'change is' : 'changes are'} not committed`);
  }
  return lost.length ? lost.join('; ').replace(/^./, first => first.toUpperCase()) + '.' : '';
}
