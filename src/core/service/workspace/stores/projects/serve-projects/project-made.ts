/* Opening a project, and making a new one with the wizard. */
import type { Held, Place } from './projects-shared';
import { EXAMPLES, EXAMPLES_NAME, type MadeIn, NEW_PROJECT, branchNamed, fromHome, placed } from '../../projects';
import { Refused } from '../../../../../storage/backend';
import type { Account } from '../../../accounts';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { Projects } from '../../../../../storage/gen/adp/storage/v1/projects_pb';
import { type Workspace, accountOf } from '../../shared';
import type { Call } from '../../../../calls/core';
import { projectWizard } from '../../../../catalogue';
import { Catalogue, type ProjectWizard } from '../../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { exampleCopy, exampleOffers } from '../../../examples';
import { homedir } from 'node:os';
import { readdir, rm, statIfThere } from '../../../../../files';
import { ChangeState } from '../../../../../storage/gen/adp/storage/v1/git_pb';
import { addRemoteTo, init, remoteNames } from '../../../../../git/program/repository';
import { commit } from '../../../../../git/program/changes/commit';
import { GitRefused } from '../../../../../git/program/run';
import { projectName } from '../../../../making/wizard-plan';
import { projectNameRefusal, slug } from '../../../../../storage/rules/names-and-paths';
import { repositoryOf } from '../../../files/where';
import { newProject } from '../../../create';
import { nonEmpty } from '../../../../../platform/present';
import { addressRefusal } from '../../../../../storage/remotes';
import { writeNew } from '../../../files/write/write-new';
import { trustKept } from '../../../trust';
import { ignored } from '../../../../../log';
import type { ProjectPlacesParts } from './project-places';

/** What the rest of it takes of this. */
export interface ServeProjectMakingParts {
  readonly chosen: (place: Place, id: string) => Held;
  readonly folderFor: (given: string, name: string, made: MadeIn, base?: string) => Promise<string>;
  readonly enter: (
    account: Account,
    given: string,
    givenRoot: string,
    call: Call,
  ) => Promise<{
    project: {
      workspaceId: string;
      id: string;
      name: string;
      initials: string;
      color: string;
      path: string;
      branch: string;
      repository: string;
      ref: string;
      root: string;
    };
  }>;
  readonly workspaceName: (place: Place, given: string, but?: Held) => string;
}

/** Opening a project, and making a new one with the wizard. */
export function serveProjectMaking(
  workspace: Workspace,
  {
    placeOf,
    server,
    snapshot,
    confined,
    withStarted,
    list,
    tell,
    projectOf,
    listOf,
    keep,
    holding,
  }: ProjectPlacesParts,
): ServeProjectMakingParts {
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
    /* Its levels and its files are read from here on, and the page does not wait for that: it goes to the IDE meanwhile,
       which asks what is wrong in the project itself (Status.Read, which waits for it). A large project opens about a
       tenth of a second sooner for it (SC-013). errors is what is known by now. */
    opened.disk.shown().catch(ignored('workspace/stores/projects'));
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
    const entry = await statIfThere(path);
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
      if (!taken.has(at) && !(await statIfThere(at))) {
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
    const branch = nonEmpty(request.branch.trim()) ?? nonEmpty(copy?.branch) ?? 'main';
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
  return { chosen, folderFor, enter, workspaceName };
}
